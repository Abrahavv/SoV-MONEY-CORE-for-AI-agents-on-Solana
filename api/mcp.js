import { ALLOWED_OUTPUT_MINTS, evaluateSoV } from '../lib/sovOracle.mjs';
import { fetchJupiterQuote } from '../lib/jupiter.mjs';

const SERVER_INFO = {
  name: 'sov-money-core',
  version: '1.0.0'
};

const TOOLS = [
  {
    name: 'evaluate_hard_money_allocation',
    description:
      'Deterministic Hard-Money (Store of Value) treasury allocation oracle on Solana powered live by CoinGecko MCP. Evaluates Bitcoin (cbBTC/WBTC), Tokenized Gold (XAUt0/GLDx), US Treasuries (USDY/SGOVx), and Blue-Chip Equities (SPYx/NVDAx) across 3 fail-closed safety gates (Liquidity >= $250K & Water-Filling capped at 2.00% pool impact, Spread <= +-1.50% vs spot, 24h DEX volume/security), returning exact 10,000 bps weights, USD allocations, SHA-256 proof digest, and Solana Memo payload.',
    inputSchema: {
      type: 'object',
      properties: {
        amountUsd: {
          type: 'number',
          description: 'Treasury capital in USD to allocate ($10 to $10,000,000).',
          minimum: 10,
          maximum: 10000000
        },
        mandate: {
          type: 'string',
          enum: ['preservation', 'balanced', 'hard_money'],
          description: 'Treasury mandate: preservation (15/35/40/10), balanced (30/25/25/20), or hard_money (55/35/10/0).'
        }
      },
      required: ['amountUsd']
    },
    annotations: { readOnlyHint: true }
  },
  {
    name: 'audit_solana_sov_candidates',
    description:
      'Returns the complete 3-gate live audit matrix for all 8 verified Solana Hard-Money SPL mints (DEX price, CoinGecko spot reference, spread bps, primary pool liquidity, 24h volume, and pass/fail gate status).',
    inputSchema: {
      type: 'object',
      properties: {
        amountUsd: {
          type: 'number',
          description: 'Reference capital in USD to compute pool impact bps (default 5000).',
          minimum: 10,
          maximum: 10000000
        }
      }
    },
    annotations: { readOnlyHint: true }
  },
  {
    name: 'quote_solana_execution',
    description:
      'Fetches a live Mainnet swap quote via Jupiter Quote API from USDC into one of the 8 allowlisted Solana Hard-Money SPL mints.',
    inputSchema: {
      type: 'object',
      properties: {
        outputMint: {
          type: 'string',
          description: 'Allowlisted Solana SPL mint address (cbBTC, WBTC, XAUt0, GLDx, USDY, SGOVx, SPYx, or NVDAx).'
        },
        amountUsd: {
          type: 'number',
          description: 'USDC amount in USD to swap ($1 to $10,000,000).',
          minimum: 1,
          maximum: 10000000
        },
        slippageBps: {
          type: 'number',
          description: 'Max slippage in basis points (10 to 300, default 50).'
        }
      },
      required: ['outputMint', 'amountUsd']
    },
    annotations: { readOnlyHint: true }
  }
];

const MAX_BODY_BYTES = 65_536;

async function readJsonBody(req) {
  const contentLen = Number(req.headers?.['content-length'] || 0);
  if (Number.isFinite(contentLen) && contentLen > MAX_BODY_BYTES) {
    const err = new Error('Payload too large');
    err.statusCode = 413;
    throw err;
  }
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
      const err = new Error('Payload too large');
      err.statusCode = 413;
      throw err;
    }
    return JSON.parse(req.body || '{}');
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      const err = new Error('Payload too large');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

async function handleRpcMessage(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
    return {
      jsonrpc: '2.0',
      id: msg?.id ?? null,
      error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' }
    };
  }

  // Notifications have no id -> caller sends 202 Accepted when no responses remain
  if (msg.id === undefined) {
    return null;
  }

  const { id, method, params } = msg;

  if (method === 'initialize') {
    const requestedVersion = params?.protocolVersion;
    const protocolVersion =
      requestedVersion === '2024-11-05' ? '2024-11-05' : '2025-03-26';
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
        instructions:
          'Use evaluate_hard_money_allocation before moving Solana treasury capital into BTC, Gold, US Treasuries, or Equities. Market & onchain data powered by CoinGecko API.'
      }
    };
  }

  if (method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }

  if (method === 'tools/list') {
    return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const args = params?.arguments || {};

    try {
      if (toolName === 'evaluate_hard_money_allocation') {
        const verdict = await evaluateSoV({
          amountUsd: Number(args.amountUsd ?? 5000),
          mandate: args.mandate || 'balanced'
        });
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(verdict, null, 2) }]
          }
        };
      }

      if (toolName === 'audit_solana_sov_candidates') {
        const verdict = await evaluateSoV({
          amountUsd: Number(args.amountUsd ?? 5000),
          mandate: 'balanced'
        });
        const output = {
          asOfTs: verdict.asOfTs,
          dataSource: verdict.dataSource,
          gatesConfig: verdict.gatesConfig,
          candidates: verdict.candidateAudit
        };
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(output, null, 2) }]
          }
        };
      }

      if (toolName === 'quote_solana_execution') {
        const outputMint = String(args.outputMint || '').trim();
        if (!ALLOWED_OUTPUT_MINTS.has(outputMint)) {
          throw new Error('outputMint is not in the verified 8-asset Hard-Money allowlist');
        }
        const amountUsd = Number(args.amountUsd || 0);
        if (!Number.isFinite(amountUsd) || amountUsd < 1 || amountUsd > 10_000_000) {
          throw new Error('amountUsd must be between $1 and $10,000,000');
        }
        const slippageBps = Math.min(300, Math.max(10, Number(args.slippageBps || 50)));
        const quote = await fetchJupiterQuote(
          outputMint,
          Math.round(amountUsd * 1_000_000),
          slippageBps
        );
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(quote, null, 2) }]
          }
        };
      }

      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Unknown tool: ${toolName}` }
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: `Error: ${err.message}` }]
        }
      };
    }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` }
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Mcp-Session-Id');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method === 'DELETE') {
    res.statusCode = 200;
    res.end();
    return;
  }

  if (req.method === 'GET') {
    const accept = String(req.headers.accept || '');
    // Stateless Streamable HTTP MCP spec: return 405 for standalone SSE stream probes
    if (accept.includes('text/event-stream') && !accept.includes('text/html')) {
      res.statusCode = 405;
      res.setHeader('Allow', 'POST, OPTIONS');
      res.end();
      return;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify(
        {
          server: SERVER_INFO.name,
          version: SERVER_INFO.version,
          transport: 'MCP Streamable HTTP (POST JSON-RPC 2.0)',
          endpoint: '/api/mcp',
          attribution: 'Market & onchain data powered by CoinGecko API',
          connectClaudeCode: 'claude mcp add --transport http sov-money-core <ORIGIN>/api/mcp',
          tools: TOOLS.map((t) => ({ name: t.name, description: t.description }))
        },
        null,
        2
      )
    );
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end();
    return;
  }

  res.setHeader('Cache-Control', 'no-store');
  try {
    const body = await readJsonBody(req);
    if (Array.isArray(body)) {
      const results = (await Promise.all(body.map(handleRpcMessage))).filter(Boolean);
      if (results.length === 0) {
        res.statusCode = 202;
        res.end();
        return;
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(results));
      return;
    }

    const single = await handleRpcMessage(body);
    if (single === null) {
      res.statusCode = 202;
      res.end();
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(single));
  } catch (err) {
    res.statusCode = err.statusCode === 413 ? 413 : 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: {
          code: err.statusCode === 413 ? -32000 : -32700,
          message: err.statusCode === 413 ? 'Payload too large' : 'Invalid JSON payload'
        }
      })
    );
  }
}
