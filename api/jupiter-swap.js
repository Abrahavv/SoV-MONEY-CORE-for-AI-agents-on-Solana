import { validateExecutionGuard } from '../lib/sovOracle.mjs';
import { buildJupiterSwapTransaction } from '../lib/jupiter.mjs';

const MAX_BODY_BYTES = 65_536;

async function readJsonBody(req) {
  const contentLen = Number(req.headers?.['content-length'] || 0);
  if (Number.isFinite(contentLen) && contentLen > MAX_BODY_BYTES) {
    const err = new Error('Payload too large');
    err.statusCode = 413;
    throw err;
  }
  if (req.body && typeof req.body === 'object') {
    if (Buffer.byteLength(JSON.stringify(req.body), 'utf8') > MAX_BODY_BYTES) {
      const err = new Error('Payload too large');
      err.statusCode = 413;
      throw err;
    }
    return req.body;
  }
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

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Allow', 'POST, OPTIONS');
    res.end();
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Allow', 'POST, OPTIONS');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  try {
    const body = await readJsonBody(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
      return;
    }

    const outputMint = String(body.outputMint || '').trim();
    const amountUsd = Number(body.amountUsd || 0);
    const userPublicKey = String(body.userPublicKey || '').trim();
    const rawSlippage = body.slippageBps !== undefined ? Number(body.slippageBps) : 50;

    if (!Number.isFinite(rawSlippage) || rawSlippage < 10 || rawSlippage > 300) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: 'slippageBps must be a number between 10 and 300' }));
      return;
    }
    const slippageBps = Math.round(rawSlippage);

    // Server-side fail-closed enforcement: allowlist + live 3 safety gates + <= 2.00% primary pool ceiling
    await validateExecutionGuard({ outputMint, amountUsd });

    const amountAtomic = Math.round(amountUsd * 1_000_000);
    const txPayload = await buildJupiterSwapTransaction({
      outputMint,
      amountAtomic,
      slippageBps,
      userPublicKey
    });

    res.statusCode = 200;
    res.end(JSON.stringify(txPayload));
  } catch (err) {
    if (err instanceof SyntaxError) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
      return;
    }
    const code =
      err?.statusCode === 413
        ? 413
        : err?.statusCode === 403
          ? 403
          : err?.statusCode === 400
            ? 400
            : 502;
    res.statusCode = code;
    const msg =
      code === 502
        ? 'Jupiter transaction builder temporarily unavailable'
        : err?.message || 'Swap transaction build failed';
    res.end(JSON.stringify({ error: msg }));
  }
}
