import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

function parseArgs(argv) {
  const opts = {
    amountUsd: 100_000,
    mandate: 'balanced',
    mcpUrl: process.env.SOV_MCP_URL || '',
    vaultPubkey: process.env.SOV_VAULT_PUBKEY || 'Vote111111111111111111111111111111111111111',
    jsonOnly: false
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if ((a === '--amount' || a === '--capital') && argv[i + 1]) {
      opts.amountUsd = Number(argv[++i]);
    } else if (a === '--mandate' && argv[i + 1]) {
      opts.mandate = String(argv[++i]).trim();
    } else if (a === '--mcp-url' && argv[i + 1]) {
      opts.mcpUrl = String(argv[++i]).trim();
    } else if (a === '--vault' && argv[i + 1]) {
      opts.vaultPubkey = String(argv[++i]).trim();
    } else if (a === '--json') {
      opts.jsonOnly = true;
    }
  }
  return opts;
}

async function rpcCall(mcpUrl, id, method, params) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const body =
      id === null
        ? { jsonrpc: '2.0', method, ...(params ? { params } : {}) }
        : { jsonrpc: '2.0', id, method, params: params || {} };
    const res = await fetch(mcpUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream'
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    clearTimeout(timer);
    if (id === null) {
      assert.equal(res.status, 202, `Expected 202 for notification ${method}, got ${res.status}`);
      return null;
    }
    assert.equal(res.status, 200, `MCP HTTP ${res.status} on ${method}`);
    const payload = await res.json();
    if (payload.error) {
      throw new Error(`MCP RPC error (${payload.error.code}): ${payload.error.message}`);
    }
    return payload.result;
  } finally {
    clearTimeout(timer);
  }
}

function recomputeIndependentSha256(verdict) {
  const canonicalPayload = {
    asOfTs: verdict.asOfTs,
    mandate: verdict.mandate.id,
    amountUsd: verdict.amountUsd,
    source: verdict.dataSource.source,
    endpoint: verdict.dataSource.endpoint,
    allocations: verdict.allocations.map((a) => ({
      symbol: a.symbol,
      mint: a.mint,
      weightBps: a.weightBps,
      allocationUsd: a.allocationUsd,
      dexPriceUsd: a.dexPriceUsd,
      spreadBps: a.spreadBps
    })),
    rejections: verdict.rejections.map((r) => ({ pillarId: r.pillarId, reasons: r.reasons }))
  };
  return crypto.createHash('sha256').update(JSON.stringify(canonicalPayload)).digest('hex');
}

function formatAtomic(rawAtomic, decimals) {
  const raw = BigInt(String(rawAtomic || '0'));
  const base = 10n ** BigInt(decimals);
  const whole = raw / base;
  const frac = (raw % base).toString().padStart(decimals, '0').slice(0, 5);
  return `${whole.toLocaleString('en-US')}.${frac}`;
}

async function bootEphemeralServer(port) {
  const child = spawn(process.execPath, ['server.mjs'], {
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Ephemeral MCP server boot timeout')), 6000);
    child.stdout.on('data', (chunk) => {
      if (chunk.toString().includes(String(port))) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
  return child;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  let ephemeralProc = null;
  let mcpUrl = opts.mcpUrl;

  if (!mcpUrl) {
    const ephemeralPort = 3580 + Math.floor(Math.random() * 200);
    ephemeralProc = await bootEphemeralServer(ephemeralPort);
    mcpUrl = `http://localhost:${ephemeralPort}/api/mcp`;
  }

  try {
    // Stage 1: MCP Protocol Handshake & Capability Discovery
    const initRes = await rpcCall(mcpUrl, 1, 'initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'sov-autonomous-treasury-agent', version: '1.0.0' }
    });
    await rpcCall(mcpUrl, null, 'notifications/initialized');
    const toolsRes = await rpcCall(mcpUrl, 2, 'tools/list', {});
    const toolNames = new Set((toolsRes.tools || []).map((t) => t.name));
    for (const reqTool of [
      'audit_solana_sov_candidates',
      'evaluate_hard_money_allocation',
      'quote_solana_execution',
      'build_solana_swap_transaction'
    ]) {
      assert.ok(toolNames.has(reqTool), `Missing required MCP tool: ${reqTool}`);
    }

    // Stage 2: Full 8-Asset Safety Gate Audit via CoinGecko MCP
    const auditCall = await rpcCall(mcpUrl, 3, 'tools/call', {
      name: 'audit_solana_sov_candidates',
      arguments: { amountUsd: opts.amountUsd }
    });
    assert.ok(!auditCall.isError, 'audit_solana_sov_candidates returned an error');
    const audit = JSON.parse(auditCall.content[0].text);

    // Stage 3: Deterministic Water-Filling Allocation & Independent Cryptographic Verification
    const evalCall = await rpcCall(mcpUrl, 4, 'tools/call', {
      name: 'evaluate_hard_money_allocation',
      arguments: { amountUsd: opts.amountUsd, mandate: opts.mandate }
    });
    assert.ok(!evalCall.isError, evalCall.content?.[0]?.text || 'Allocation failed');
    const verdict = JSON.parse(evalCall.content[0].text);

    const sumBps = verdict.allocations.reduce((s, a) => s + a.weightBps, 0);
    const sumCents = Math.round(verdict.allocations.reduce((s, a) => s + a.allocationUsd, 0) * 100);
    const expectedCents = Math.round(verdict.amountUsd * 100);
    assert.equal(sumBps, 10_000, `Invariant breach: basis points sum ${sumBps} !== 10000`);
    assert.equal(sumCents, expectedCents, `Invariant breach: cents ${sumCents} !== ${expectedCents}`);

    const recomputedHash = recomputeIndependentSha256(verdict);
    assert.equal(
      recomputedHash,
      verdict.proof.hash,
      'CRITICAL: Independent SHA-256 digest mismatch — halting fail-closed'
    );

    // Stage 4: Active Guardrail Probe & Approved Jupiter Mainnet Execution Routing
    const failedCandidate = audit.candidates.find((c) => !c.eligibleForCap);
    let guardrailVerified = false;
    if (failedCandidate) {
      const blockedProbe = await rpcCall(mcpUrl, 5, 'tools/call', {
        name: 'quote_solana_execution',
        arguments: { outputMint: failedCandidate.mint, amountUsd: 100 }
      });
      assert.equal(
        Boolean(blockedProbe.isError),
        true,
        `Guardrail breach: rejected candidate ${failedCandidate.symbol} was not blocked`
      );
      guardrailVerified = true;
    }

    const executionPlan = [];
    let rpcId = 10;
    for (const leg of verdict.allocations) {
      if (leg.pillarId === 'usdc_fallback') {
        executionPlan.push({
          symbol: 'USDC',
          mint: leg.mint,
          weightBps: leg.weightBps,
          allocationUsd: leg.allocationUsd,
          action: 'HOLD_NATIVE_USDC_RESERVE',
          route: 'No DEX swap (2.00% pool cap overflow protection)',
          priceImpactPct: 0,
          priceImpactBps: 0
        });
        continue;
      }

      const quoteCall = await rpcCall(mcpUrl, rpcId++, 'tools/call', {
        name: 'quote_solana_execution',
        arguments: {
          outputMint: leg.mint,
          amountUsd: leg.allocationUsd,
          slippageBps: 50
        }
      });

      if (quoteCall.isError) {
        executionPlan.push({
          symbol: leg.symbol,
          mint: leg.mint,
          weightBps: leg.weightBps,
          allocationUsd: leg.allocationUsd,
          action: 'DEFERRED_QUOTE_UNAVAILABLE',
          route: quoteCall.content?.[0]?.text || 'Quote unavailable',
          priceImpactPct: null,
          priceImpactBps: null
        });
      } else {
        const q = JSON.parse(quoteCall.content[0].text);
        assert.ok(
          q.priceImpactBps <= 200,
          `Execution halted: ${leg.symbol} Jupiter impact ${q.priceImpactPct}% exceeds 2.00% cap`
        );

        let txBytesLength = null;
        if (executionPlan.filter((x) => x.txBytesLength).length === 0) {
          const txCall = await rpcCall(mcpUrl, rpcId++, 'tools/call', {
            name: 'build_solana_swap_transaction',
            arguments: {
              outputMint: leg.mint,
              amountUsd: leg.allocationUsd,
              userPublicKey: opts.vaultPubkey,
              slippageBps: 50
            }
          });
          if (!txCall.isError) {
            const txObj = JSON.parse(txCall.content[0].text);
            txBytesLength = Buffer.from(txObj.swapTransactionBase64 || '', 'base64').length;
            assert.ok(txBytesLength > 200, 'Expected valid serialized Solana VersionedTransaction');
          }
        }

        executionPlan.push({
          symbol: leg.symbol,
          mint: leg.mint,
          weightBps: leg.weightBps,
          allocationUsd: leg.allocationUsd,
          estimatedOutput: `${formatAtomic(q.outAmount, leg.decimals)} ${leg.symbol}`,
          action: txBytesLength ? `VERSIONED_TX_BUILT (${txBytesLength}B)` : 'READY_FOR_SIGNING',
          txBytesLength,
          route: (q.routePlan || []).map((r) => r.dex).join(' -> ') || 'Jupiter Mainnet',
          priceImpactPct: q.priceImpactPct,
          priceImpactBps: q.priceImpactBps,
          jupiterSwapUrl: q.jupiterSwapUrl
        });
      }
    }

    const report = {
      agent: 'sov-autonomous-treasury-agent/1.0.0',
      mcpServer: `${initRes.serverInfo.name}@${initRes.serverInfo.version}`,
      protocolVersion: initRes.protocolVersion,
      asOfTs: verdict.asOfTs,
      dataSource: verdict.dataSource,
      mandate: verdict.mandate,
      amountUsd: verdict.amountUsd,
      status: verdict.status,
      invariants: {
        exactTenThousandBps: sumBps === 10_000,
        exactUsdCents: sumCents === expectedCents,
        independentSha256Verified: true,
        rejectedMintGuardrailBlocked: guardrailVerified
      },
      proof: verdict.proof,
      executionPlan
    };

    if (opts.jsonOnly) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }

    console.log('=== SoV-Money Core · Autonomous MCP Treasury Agent ===');
    console.log(`MCP Transport : ${mcpUrl} (Protocol ${report.protocolVersion})`);
    console.log(`Market Feed   : ${verdict.dataSource.source} (${verdict.dataSource.endpoint})`);
    console.log(`Capital / Mode: $${verdict.amountUsd.toLocaleString('en-US')} · ${verdict.mandate.label}`);
    console.log(`Verdict Status: ${verdict.status}`);
    console.log(`Proof SHA-256 : ${verdict.proof.hash} [VERIFIED INDEPENDENTLY]`);
    console.log(`Solana Memo   : ${verdict.proof.memoPayload}\n`);
    console.log('Execution Plan:');
    for (const step of executionPlan) {
      const pct = (step.weightBps / 100).toFixed(2).padStart(6, ' ');
      const usd = `$${step.allocationUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`.padStart(12, ' ');
      const out = step.estimatedOutput ? ` -> ${step.estimatedOutput}` : '';
      const imp = step.priceImpactPct != null ? ` (impact ${step.priceImpactPct.toFixed(3)}%)` : '';
      console.log(`  • [${pct}% | ${usd}] ${step.symbol.padEnd(6, ' ')} ${step.action}${out} via ${step.route}${imp}`);
    }
    console.log(`\nAttribution   : ${verdict.dataSource.attribution}`);
  } finally {
    if (ephemeralProc) ephemeralProc.kill();
  }
}

main().catch((err) => {
  console.error(`AUTONOMOUS AGENT HALTED (FAIL-CLOSED): ${err.message}`);
  process.exit(1);
});
