import { USDC_MINT } from './sovOracle.mjs';

const JUP_ENDPOINTS = [
  'https://lite-api.jup.ag/swap/v1/quote',
  'https://quote-api.jup.ag/v6/quote'
];

const MAX_JUPITER_IMPACT_BPS = 200; // 2.00% fail-closed execution ceiling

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
        lastError = `HTTP ${res.status} from Jupiter`;
        continue;
      }
      const data = await res.json();

      // Jupiter quote API returns priceImpactPct as a decimal fraction (e.g. "0.007595" = 0.7595% = 76 bps)
      const rawRatio = Number(data.priceImpactPct || 0);
      const safeRatio = Number.isFinite(rawRatio) ? Math.max(0, rawRatio) : 0;
      const priceImpactPct = Number((safeRatio * 100).toFixed(4));
      const priceImpactBps = Math.round(safeRatio * 10_000);

      if (priceImpactBps > MAX_JUPITER_IMPACT_BPS) {
        const err = new Error(
          `FAIL_CLOSED_JUPITER_IMPACT: quoted route impact ${priceImpactPct.toFixed(2)}% exceeds 2.00% safety ceiling`
        );
        err.statusCode = 403;
        throw err;
      }

      return {
        endpoint: base,
        inputMint: USDC_MINT,
        outputMint,
        inAmount: String(data.inAmount),
        outAmount: String(data.outAmount),
        slippageBps,
        priceImpactPct,
        priceImpactBps,
        routePlan: (data.routePlan || []).map((r) => ({
          dex: r.swapInfo?.label || 'Solana DEX',
          percent: r.percent ?? 100
        })),
        jupiterSwapUrl: `https://jup.ag/swap/USDC-${outputMint}`
      };
    } catch (e) {
      if (e?.statusCode === 403) throw e;
      lastError = 'Jupiter routing service temporarily unavailable';
    }
  }
  const err = new Error(lastError);
  err.statusCode = 502;
  throw err;
}
