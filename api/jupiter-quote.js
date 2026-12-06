import { ALLOWED_OUTPUT_MINTS } from '../lib/sovOracle.mjs';
import { fetchJupiterQuote } from '../lib/jupiter.mjs';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  try {
    const url = new URL(req.url, 'http://localhost');
    const outputMint = (url.searchParams.get('outputMint') || '').trim();
    const amountUsd = Number(url.searchParams.get('amountUsd') || 0);
    const slippageBps = Math.min(300, Math.max(10, Number(url.searchParams.get('slippageBps') || 50)));

    if (!ALLOWED_OUTPUT_MINTS.has(outputMint)) {
      res.statusCode = 403;
      res.end(JSON.stringify({ error: 'outputMint not in SoV allowlist' }));
      return;
    }
    if (!Number.isFinite(amountUsd) || amountUsd < 1 || amountUsd > 10_000_000) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: 'Invalid amountUsd' }));
      return;
    }

    const amountAtomic = Math.round(amountUsd * 1_000_000);
    const quote = await fetchJupiterQuote(outputMint, amountAtomic, slippageBps);
    res.statusCode = 200;
    res.end(JSON.stringify(quote));
  } catch (err) {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: err.message || 'Jupiter quote failed' }));
  }
}
