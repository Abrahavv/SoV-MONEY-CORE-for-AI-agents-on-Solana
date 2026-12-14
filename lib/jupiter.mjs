import { USDC_MINT } from './sovOracle.mjs';

const JUP_QUOTE_ENDPOINTS = [
  {
    quoteUrl: 'https://lite-api.jup.ag/swap/v1/quote',
    swapUrl: 'https://lite-api.jup.ag/swap/v1/swap'
  },
  {
    quoteUrl: 'https://quote-api.jup.ag/v6/quote',
    swapUrl: 'https://quote-api.jup.ag/v6/swap'
  }
];

const MAX_JUPITER_IMPACT_BPS = 200; // 2.00% fail-closed execution ceiling
const BASE58_PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

async function fetchRawJupiterQuotePair(outputMint, amountAtomic, slippageBps) {
  let lastError = 'Jupiter quote unavailable';
  for (const pair of JUP_QUOTE_ENDPOINTS) {
    const qs = new URLSearchParams({
      inputMint: USDC_MINT,
      outputMint,
      amount: String(amountAtomic),
      slippageBps: String(slippageBps)
    });
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${pair.quoteUrl}?${qs}`, {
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

      const normalized = {
        endpoint: pair.quoteUrl,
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

      return { pair, rawQuote: data, normalized };
    } catch (e) {
      if (e?.statusCode === 403) throw e;
      lastError = 'Jupiter routing service temporarily unavailable';
    }
  }
  const err = new Error(lastError);
  err.statusCode = 502;
  throw err;
}

export async function fetchJupiterQuote(outputMint, amountAtomic, slippageBps) {
  const { normalized } = await fetchRawJupiterQuotePair(outputMint, amountAtomic, slippageBps);
  return normalized;
}

export async function buildJupiterSwapTransaction({
  outputMint,
  amountAtomic,
  slippageBps,
  userPublicKey
}) {
  const cleanPubkey = String(userPublicKey || '').trim();
  if (!BASE58_PUBKEY_RE.test(cleanPubkey)) {
    const err = new Error('Invalid Solana userPublicKey (must be Base58 32-44 chars)');
    err.statusCode = 400;
    throw err;
  }

  const { pair, rawQuote, normalized } = await fetchRawJupiterQuotePair(
    outputMint,
    amountAtomic,
    slippageBps
  );

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(pair.swapUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json'
      },
      body: JSON.stringify({
        quoteResponse: rawQuote,
        userPublicKey: cleanPubkey,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true
      }),
      signal: controller.signal
    });
    clearTimeout(timer);

    if (!res.ok) {
      const err = new Error('Jupiter transaction builder temporarily unavailable');
      err.statusCode = 502;
      throw err;
    }

    const swapData = await res.json();
    if (!swapData?.swapTransaction || typeof swapData.swapTransaction !== 'string') {
      const err = new Error('Jupiter did not return a valid VersionedTransaction');
      err.statusCode = 502;
      throw err;
    }

    return {
      swapEndpoint: pair.swapUrl,
      userPublicKey: cleanPubkey,
      swapTransactionBase64: swapData.swapTransaction,
      lastValidBlockHeight: swapData.lastValidBlockHeight ?? null,
      prioritizationFeeLamports: swapData.prioritizationFeeLamports ?? 0,
      quote: normalized
    };
  } catch (e) {
    clearTimeout(timer);
    if (e?.statusCode === 400 || e?.statusCode === 403 || e?.statusCode === 502) throw e;
    const err = new Error('Jupiter transaction builder temporarily unavailable');
    err.statusCode = 502;
    throw err;
  }
}
