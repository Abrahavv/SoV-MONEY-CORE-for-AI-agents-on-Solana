import { USDC_MINT } from './sovOracle.mjs';
import { isValidSolanaAddress } from './mcpClient.mjs';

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
const QUOTE_CACHE_TTL_MS = 10_000;
const MAX_QUOTE_CACHE = 64;
const quoteCache = new Map();
const quoteInflight = new Map();

function getCachedQuote(key, now) {
  const entry = quoteCache.get(key);
  if (!entry) return null;
  if (now - entry.ts >= QUOTE_CACHE_TTL_MS) {
    quoteCache.delete(key);
    return null;
  }
  quoteCache.delete(key);
  quoteCache.set(key, entry);
  return entry.value;
}

function setCachedQuote(key, value) {
  const now = Date.now();
  for (const [k, v] of quoteCache) {
    if (now - v.ts >= QUOTE_CACHE_TTL_MS) quoteCache.delete(k);
  }
  if (quoteCache.has(key)) quoteCache.delete(key);
  for (let i = 0; i < MAX_QUOTE_CACHE && quoteCache.size >= MAX_QUOTE_CACHE; i++) {
    const oldest = quoteCache.keys().next().value;
    if (oldest === undefined) break;
    quoteCache.delete(oldest);
  }
  quoteCache.set(key, { ts: now, value });
}

async function fetchJupWithBackoff(url, options, timeoutMs = 6000) {
  for (let attempt = 0; attempt <= 1; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timer);
      if (res.status === 429 && attempt === 0) {
        const retrySec = Number(res.headers.get('retry-after'));
        const delayMs = Number.isFinite(retrySec) && retrySec > 0
          ? Math.min(2000, retrySec * 1000)
          : 500 + Math.floor(Math.random() * 250);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
      throw err;
    }
  }
}

async function fetchRawJupiterQuotePair(outputMint, amountAtomic, slippageBps, { bypassCache = false } = {}) {
  const cacheKey = `${outputMint}|${amountAtomic}|${slippageBps}`;
  if (!bypassCache) {
    const hit = getCachedQuote(cacheKey, Date.now());
    if (hit) return hit;
    if (quoteInflight.has(cacheKey)) return quoteInflight.get(cacheKey);
  }

  const task = (async () => {
    let lastError = 'Jupiter quote unavailable';
    for (const pair of JUP_QUOTE_ENDPOINTS) {
      const qs = new URLSearchParams({
        inputMint: USDC_MINT,
        outputMint,
        amount: String(amountAtomic),
        slippageBps: String(slippageBps)
      });
      try {
        const res = await fetchJupWithBackoff(
          `${pair.quoteUrl}?${qs}`,
          { headers: { accept: 'application/json' } },
          6000
        );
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

        const out = { pair, rawQuote: data, normalized };
        setCachedQuote(cacheKey, out);
        return out;
      } catch (e) {
        if (e?.statusCode === 403) throw e;
        lastError = 'Jupiter routing service temporarily unavailable';
      }
    }
    const err = new Error(lastError);
    err.statusCode = 502;
    throw err;
  })();

  if (!bypassCache) quoteInflight.set(cacheKey, task);
  try {
    return await task;
  } finally {
    if (!bypassCache) quoteInflight.delete(cacheKey);
  }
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
  if (!isValidSolanaAddress(cleanPubkey)) {
    const err = new Error('Invalid Solana userPublicKey (must decode to 32-byte Base58 Ed25519 key)');
    err.statusCode = 400;
    throw err;
  }

  const { pair, rawQuote, normalized } = await fetchRawJupiterQuotePair(
    outputMint,
    amountAtomic,
    slippageBps,
    { bypassCache: true }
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
