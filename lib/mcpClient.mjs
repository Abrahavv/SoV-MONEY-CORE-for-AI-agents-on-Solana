import fs from 'node:fs';
import path from 'node:path';

const MCP_ENDPOINT = 'https://mcp.api.coingecko.com/mcp';
const PRO_REST_BASE = 'https://pro-api.coingecko.com/api/v3';
const CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 32;
const FETCH_TIMEOUT_MS = 12_000;

const cache = new Map();
const inflight = new Map();

function setBoundedCache(key, value) {
  if (cache.size >= MAX_CACHE_ENTRIES && !cache.has(key)) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, value);
}

function getServerApiKey() {
  if (process.env.COINGECKO_API_KEY) return process.env.COINGECKO_API_KEY.trim();
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    const raw = fs.readFileSync(envPath, 'utf8');
    const match = raw.match(/^COINGECKO_API_KEY=(.+)$/m);
    if (match) return match[1].trim().replace(/^['"]|['"]$/g, '');
  } catch {}
  return '';
}

function parseMcpStreamableBody(text) {
  const dataLines = text.split(/\r?\n/).filter((l) => l.startsWith('data:'));
  if (dataLines.length > 0) {
    for (let i = dataLines.length - 1; i >= 0; i--) {
      const payload = dataLines[i].slice(5).trim();
      if (!payload) continue;
      try {
        return JSON.parse(payload);
      } catch {}
    }
  }
  return JSON.parse(text);
}

function numOrZero(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function numOrNull(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

async function fetchWithTimeout(url, options, retries = 1) {
  let lastRes;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timer);
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        lastRes = res;
        const retryAfterSec = Number(res.headers.get('retry-after'));
        const delayMs =
          Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? Math.min(3000, Math.max(500, retryAfterSec * 1000))
            : 500 * (attempt + 1);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  return lastRes;
}

function normalizeOnchainTokens(onchain) {
  const poolMap = new Map();
  for (const p of onchain?.included || []) {
    poolMap.set(p.id, {
      name: p.attributes?.name || null,
      address: p.attributes?.address || null,
      reserveUsd: numOrZero(p.attributes?.reserve_in_usd),
      vol24hUsd: numOrZero(p.attributes?.volume_usd?.h24),
      priceChange24h: numOrZero(p.attributes?.price_change_percentage?.h24)
    });
  }
  return (onchain?.data || []).map((t) => {
    const a = t.attributes || {};
    const topPoolId = t.relationships?.top_pools?.data?.[0]?.id || null;
    const rawImg = typeof a.image_url === 'string' ? a.image_url : '';
    return {
      address: a.address,
      symbol: a.symbol,
      name: a.name,
      cgId: a.coingecko_coin_id || null,
      imageUrl: rawImg && !rawImg.includes('missing') ? rawImg : null,
      dexPriceUsd: numOrNull(a.price_usd),
      totalReserveUsd: numOrZero(a.total_reserve_in_usd),
      volume24hUsd: numOrZero(a.volume_usd?.h24),
      fdvUsd: numOrNull(a.fdv_usd),
      topPool: topPoolId ? poolMap.get(topPoolId) || null : null
    };
  });
}

async function queryViaCoinGeckoMcp(mints, refIds, trace) {
  const tInit = Date.now();
  const initRes = await fetchWithTimeout(MCP_ENDPOINT, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream'
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'sov-money-core', version: '1.0.0' }
      }
    })
  });

  const sessionId = initRes.headers.get('mcp-session-id');
  const initLatency = Date.now() - tInit;
  trace.push({
    step: 'mcp.initialize',
    endpoint: MCP_ENDPOINT,
    status: initRes.status,
    latencyMs: initLatency,
    detail: sessionId ? `session:${sessionId.slice(0, 8)}...` : 'stateless'
  });

  if (!initRes.ok) {
    throw new Error(`MCP initialize HTTP ${initRes.status}`);
  }

  const mintCsv = mints.join(',');
  const idCsv = refIds.join(',');
  const code = `
async function run(client) {
  const [spot, onchain] = await Promise.all([
    client.simple.price.get({ vs_currencies: 'usd', ids: '${idCsv}', include_24hr_change: true }),
    client.onchain.networks.tokens.multi.getAddresses('${mintCsv}', {
      network: 'solana',
      include: 'top_pools'
    })
  ]);
  return { spot, onchain };
}
`;

  const headers = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream'
  };
  if (sessionId) headers['mcp-session-id'] = sessionId;

  const tExec = Date.now();
  const execRes = await fetchWithTimeout(MCP_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'execute',
        arguments: {
          intent: 'Fetch USD spot reference prices and Solana onchain token/top_pool liquidity for SoV safety gates',
          code
        }
      }
    })
  });

  const execText = await execRes.text();
  const execLatency = Date.now() - tExec;

  if (!execRes.ok) {
    trace.push({
      step: 'mcp.tools/call(execute)',
      endpoint: MCP_ENDPOINT,
      status: execRes.status,
      latencyMs: execLatency,
      detail: 'HTTP error'
    });
    throw new Error(`MCP execute HTTP ${execRes.status}`);
  }

  const rpc = parseMcpStreamableBody(execText);
  if (rpc.error || rpc.result?.isError) {
    const errDetail = rpc.error?.message || rpc.result?.content?.[0]?.text?.slice(0, 140) || 'MCP tool error';
    trace.push({
      step: 'mcp.tools/call(execute)',
      endpoint: MCP_ENDPOINT,
      status: 502,
      latencyMs: execLatency,
      detail: errDetail
    });
    throw new Error(errDetail);
  }

  const rawText = rpc.result?.content?.[0]?.text || '{}';
  const payload = JSON.parse(rawText);
  const data = payload.result || payload;
  const tokens = normalizeOnchainTokens(data.onchain);

  trace.push({
    step: 'mcp.tools/call(execute)',
    endpoint: MCP_ENDPOINT,
    status: 200,
    latencyMs: execLatency,
    detail: `simple.price.get(${refIds.length} ids) + onchain.networks.tokens.multi(${tokens.length} Solana mints)`
  });

  return {
    source: 'coingecko-mcp',
    endpoint: MCP_ENDPOINT,
    spotById: data.spot || {},
    tokens
  };
}

async function queryViaProRestFallback(mints, refIds, apiKey, trace) {
  const headers = { 'x-cg-pro-api-key': apiKey, accept: 'application/json' };
  const t0 = Date.now();
  const [spotRes, onchainRes] = await Promise.all([
    fetchWithTimeout(
      `${PRO_REST_BASE}/simple/price?vs_currencies=usd&include_24hr_change=true&ids=${encodeURIComponent(refIds.join(','))}`,
      { headers }
    ),
    fetchWithTimeout(
      `${PRO_REST_BASE}/onchain/networks/solana/tokens/multi/${encodeURIComponent(mints.join(','))}?include=top_pools`,
      { headers }
    )
  ]);

  const latencyMs = Date.now() - t0;
  if (!spotRes.ok || !onchainRes.ok) {
    trace.push({
      step: 'pro-api.fallback',
      endpoint: PRO_REST_BASE,
      status: !spotRes.ok ? spotRes.status : onchainRes.status,
      latencyMs,
      detail: 'Pro REST fallback failed'
    });
    throw new Error(`Pro REST fallback HTTP ${spotRes.status}/${onchainRes.status}`);
  }

  const [spot, onchain] = await Promise.all([spotRes.json(), onchainRes.json()]);
  const tokens = normalizeOnchainTokens(onchain);

  trace.push({
    step: 'pro-api.fallback',
    endpoint: PRO_REST_BASE,
    status: 200,
    latencyMs,
    detail: `Pro Analyst fallback (${tokens.length} Solana mints)`
  });

  return {
    source: 'coingecko-pro-fallback',
    endpoint: PRO_REST_BASE,
    spotById: spot || {},
    tokens
  };
}

export async function fetchMarketSnapshot(mints, refIds, { bypassCache = false } = {}) {
  const cacheKey = `${mints.join(',')}|${refIds.join(',')}`;
  const now = Date.now();
  const cachedEntry = cache.get(cacheKey);
  if (!bypassCache && cachedEntry && now - cachedEntry.ts < CACHE_TTL_MS) {
    return {
      ...cachedEntry.data,
      cached: true,
      cacheAgeSec: Math.round((now - cachedEntry.ts) / 1000)
    };
  }

  if (!bypassCache && inflight.has(cacheKey)) {
    return inflight.get(cacheKey);
  }

  const task = (async () => {
    const trace = [];
    let result;
    try {
      result = await queryViaCoinGeckoMcp(mints, refIds, trace);
    } catch (mcpErr) {
      const apiKey = getServerApiKey();
      if (!apiKey) throw mcpErr;
      trace.push({
        step: 'mcp.fallback_trigger',
        endpoint: MCP_ENDPOINT,
        status: 0,
        latencyMs: 0,
        detail: mcpErr.message
      });
      result = await queryViaProRestFallback(mints, refIds, apiKey, trace);
    }

    const onchainByMint = {};
    for (const t of result.tokens) {
      if (t.address) onchainByMint[t.address] = t;
    }

    const snapshot = {
      source: result.source,
      endpoint: result.endpoint,
      fetchedAt: new Date().toISOString(),
      cached: false,
      cacheAgeSec: 0,
      trace,
      spotById: result.spotById,
      onchainByMint
    };

    setBoundedCache(cacheKey, { ts: Date.now(), data: snapshot });
    return snapshot;
  })();

  inflight.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inflight.delete(cacheKey);
  }
}
