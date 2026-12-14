import { validateExecutionGuard } from '../lib/sovOracle.mjs';
import { fetchJupiterQuote } from '../lib/jupiter.mjs';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Allow', 'GET, HEAD, OPTIONS');
    res.end();
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD, OPTIONS');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const outputMint = (url.searchParams.get('outputMint') || '').trim();
    const amountUsd = Number(url.searchParams.get('amountUsd') || 0);
    const rawSlippage = url.searchParams.has('slippageBps')
      ? Number(url.searchParams.get('slippageBps'))
      : 50;

    if (!Number.isFinite(rawSlippage) || rawSlippage < 10 || rawSlippage > 300) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: 'slippageBps must be a number between 10 and 300' }));
      return;
    }
    const slippageBps = Math.round(rawSlippage);

    // Server-side fail-closed enforcement: allowlist + live 3 safety gates + <= 2.00% primary pool ceiling
    await validateExecutionGuard({ outputMint, amountUsd });

    const amountAtomic = Math.round(amountUsd * 1_000_000);
    const quote = await fetchJupiterQuote(outputMint, amountAtomic, slippageBps);
    res.statusCode = 200;
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(quote));
  } catch (err) {
    const code = err?.statusCode === 403 ? 403 : err?.statusCode === 400 ? 400 : 502;
    res.statusCode = code;
    const msg =
      code === 502
        ? 'Jupiter routing service temporarily unavailable'
        : err?.message || 'Quote validation failed';
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ error: msg }));
  }
}
