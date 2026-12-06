import { ALLOWED_OUTPUT_MINTS, USDC_MINT } from '../lib/sovOracle.mjs';

const JUP_ENDPOINTS = [
  'https://lite-api.jup.ag/swap/v1/quote',
  'https://quote-api.jup.ag/v6/quote'
];

export async function fetchJupiterQuote(outputMint, amountAtomic, slippageBps) {
  let lastError = 'Jupiter quote unavailable';
  for (const base of JUP_ENDPOINTS) {
    const qs = new URLSearchParams({
      inputMint: USDC_MINT,
      outputMint,
      amount: String(amountAtomic),
      slippageBps: String(slippageBps)
    });
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${base}?${qs}`, {
        headers: { accept: 'application/json' },
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) {
        lastError = `HTTP ${res.status} from ${base}`;
        continue;
      }
      const data = await res.json();
      return {
        endpoint: base,
        inputMint: USDC_MINT,
        outputMint,
        inAmount: data.inAmount,
        outAmount: data.outAmount,
        priceImpactPct: Number(data.priceImpactPct || 0),
        routePlan: (data.routePlan || []).map((r) => ({
          dex: r.swapInfo?.label || 'Solana DEX',
          percent: r.percent ?? 100
        })),
        jupiterSwapUrl: `https://jup.ag/swap/USDC-${outputMint}`
      };
    } catch (e) {
      lastError = e.message;
    }
  }
  throw new Error(lastError);
}

export default async function handler(req, res) {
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

    const amountAtomic = Math.round(amountUsd * 1_000_000); // USDC 6 decimals
    const quote = await fetchJupiterQuote(outputMint, amountAtomic, slippageBps);
    res.statusCode = 200;
    res.end(JSON.stringify(quote));
  } catch (err) {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: err.message || 'Jupiter quote failed' }));
  }
}
