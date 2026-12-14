import fs from 'node:fs';
import path from 'node:path';

const PRO_MCP_ENDPOINT = 'https://mcp.pro-api.coingecko.com/mcp';
const PUBLIC_MCP_ENDPOINT = 'https://mcp.api.coingecko.com/mcp';
const PRO_REST_BASE = 'https://pro-api.coingecko.com/api/v3';
const USDC_SOLANA_ID = 'solana_EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const USDT_SOLANA_ID = 'solana_Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
const MIN_PREFERRED_POOL_USD = 250_000;

const CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 32;
const FETCH_TIMEOUT_MS = 12_000;

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const REF_ID_RE = /^[a-z0-9-]+$/;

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
  const fromEnv = process.env.COINGECKO_API_KEY ? process.env.COINGECKO_API_KEY.trim() : '';
  if (fromEnv && fromEnv !== 'your_analyst_key_here') return fromEnv;
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    const raw = fs.readFileSync(envPath, 'utf8');
    const match = raw.match(/^COINGECKO_API_KEY=(.+)$/m);
    if (match) {
      const parsed = match[1].trim().replace(/^['"]|['"]$/g, '');
      if (parsed && parsed !== 'your_analyst_key_here') return parsed;
    }
  } catch {}
  return '';
}

function validateCatalogInputs(mints, refIds, nyseAnchorIds = []) {
  if (!Array.isArray(mints) || mints.length === 0 || mints.length > 30) {
    throw new Error('Invalid mint batch size (must be 1..30)');
  }
  if (!Array.isArray(refIds) || refIds.length === 0 || refIds.length > 50) {
    throw new Error('Invalid reference ID batch size');
  }
  for (const m of mints) {
    if (typeof m !== 'string' || !MINT_RE.test(m)) {
      throw new Error('Invalid Solana mint format');
    }
  }
  for (const id of [...refIds, ...nyseAnchorIds]) {
    if (typeof id !== 'string' || !REF_ID_RE.test(id)) {
      throw new Error('Invalid CoinGecko reference ID format');
    }
  }
}

export function isNyseWeekendClosureUtc(dateObj = new Date()) {
  const day = dateObj.getUTCDay(); // 0=Sun, 1=Mon, ..., 5=Fri, 6=Sat
  const minutesUtc = dateObj.getUTCHours() * 60 + dateObj.getUTCMinutes();
  if (day === 6 || day === 0) return true;
  if (day === 5 && minutesUtc >= 21 * 60) return true; // Friday >= 21:00 UTC (after 4:00 PM ET close)
  if (day === 1 && minutesUtc < 14 * 60 + 30) return true; // Monday < 14:30 UTC (before 9:30 AM ET open)
  return false;
}

export function extractLastNyseSessionCloseUsd(pricePoints) {
  if (!Array.isArray(pricePoints) || pricePoints.length === 0) return null;
  // Walk backwards to find the most recent weekday sample inside or at NYSE close (Mon-Fri, <= 21:05 UTC)
  for (let i = pricePoints.length - 1; i >= 0; i--) {
    const entry = pricePoints[i];
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const ts = Number(entry[0]);
    const px = Number(entry[1]);
    if (!Number.isFinite(ts) || !Number.isFinite(px) || px <= 0) continue;
    const d = new Date(ts);
    const day = d.getUTCDay();
    const mins = d.getUTCHours() * 60 + d.getUTCMinutes();
    if (day >= 1 && day <= 5 && mins <= 21 * 60 + 5) {
      return px;
    }
  }
  return null;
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

async function fetchWithTimeout(url, options, retries = 2) {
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
            ? Math.min(3500, Math.max(600, retryAfterSec * 1000))
            : 650 * (attempt + 1);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 650 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  return lastRes;
}

export function normalizeOnchainTokens(onchain) {
  const poolMap = new Map();
  for (const p of onchain?.included || []) {
    poolMap.set(p.id, {
      id: p.id,
      name: p.attributes?.name || null,
      address: p.attributes?.address || null,
      reserveUsd: numOrZero(p.attributes?.reserve_in_usd),
      vol24hUsd: numOrZero(p.attributes?.volume_usd?.h24),
      rawPriceChange24h: numOrNull(p.attributes?.price_change_percentage?.h24),
      baseTokenId: p.relationships?.base_token?.data?.id || null,
      quoteTokenId: p.relationships?.quote_token?.data?.id || null
    });
  }

  return (onchain?.data || []).map((t) => {
    const a = t.attributes || {};
    const tokenRelId = t.id || (a.address ? `solana_${a.address}` : null);
    const poolIds = (t.relationships?.top_pools?.data || []).map((x) => x?.id).filter(Boolean);
    const candidatePools = poolIds.map((pid) => poolMap.get(pid)).filter(Boolean);

    const usdEligiblePools = candidatePools
      .filter((p) => {
        const isQuote = Boolean(tokenRelId && p.quoteTokenId === tokenRelId);
        const counterId = isQuote ? p.baseTokenId : p.quoteTokenId;
        return (
          (counterId === USDC_SOLANA_ID || counterId === USDT_SOLANA_ID) &&
          p.reserveUsd >= MIN_PREFERRED_POOL_USD
        );
      })
      .sort((p1, p2) => p2.reserveUsd - p1.reserveUsd);

    const chosenPool =
      usdEligiblePools[0] ||
      [...candidatePools].sort((p1, p2) => p2.reserveUsd - p1.reserveUsd)[0] ||
      null;

    let topPool = null;
    if (chosenPool) {
      const isQuoteToken = Boolean(tokenRelId && chosenPool.quoteTokenId === tokenRelId);
      const counterId = isQuoteToken ? chosenPool.baseTokenId : chosenPool.quoteTokenId;
      const isUsdPaired = counterId === USDC_SOLANA_ID || counterId === USDT_SOLANA_ID;

      let usdPriceChange24h = null;
      if (isUsdPaired && chosenPool.rawPriceChange24h !== null) {
        if (!isQuoteToken) {
          usdPriceChange24h = chosenPool.rawPriceChange24h;
        } else {
          const denom = 1 + chosenPool.rawPriceChange24h / 100;
          usdPriceChange24h = denom > 0 ? (1 / denom - 1) * 100 : null;
        }
      }

      topPool = {
        name: chosenPool.name,
        address: chosenPool.address,
        reserveUsd: chosenPool.reserveUsd,
        vol24hUsd: chosenPool.vol24hUsd,
        priceChange24h: usdPriceChange24h,
        isQuoteToken,
        isUsdPaired
      };
    }

    const rawImg = typeof a.image_url === 'string' ? a.image_url : '';
    return {
      address: a.address,
      symbol: a.symbol,
      name: a.name,
      cgId: a.coingecko_coin_id || null,
      imageUrl: rawImg && rawImg.startsWith('https://') && !rawImg.includes('missing') ? rawImg : null,
      dexPriceUsd: numOrNull(a.price_usd),
      totalReserveUsd: numOrZero(a.total_reserve_in_usd),
      volume24hUsd: numOrZero(a.volume_usd?.h24),
      fdvUsd: numOrNull(a.fdv_usd),
      topPool
    };
  });
}

async function queryViaCoinGeckoMcp(
  mints,
  refIds,
  nyseAnchorIds,
  fetchWeekendAnchors,
  trace,
  { endpoint = PUBLIC_MCP_ENDPOINT, apiKey = '' } = {}
) {
  validateCatalogInputs(mints, refIds, nyseAnchorIds);

  const baseHeaders = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream'
  };
  if (apiKey && endpoint === PRO_MCP_ENDPOINT) {
    baseHeaders['x-cg-pro-api-key'] = apiKey;
  }

  const tInit = Date.now();
  const initRes = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: baseHeaders,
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
    endpoint,
    status: initRes.status,
    latencyMs: initLatency,
    detail: sessionId ? `session:${sessionId.slice(0, 8)}...` : 'stateless'
  });

  if (!initRes.ok) {
    throw new Error(`MCP initialize HTTP ${initRes.status}`);
  }

  const safeIdCsvLiteral = JSON.stringify(refIds.join(','));
  const safeMintCsvLiteral = JSON.stringify(mints.join(','));
  const safeAnchorIdsLiteral = JSON.stringify(fetchWeekendAnchors ? nyseAnchorIds : []);

  const code = `
async function run(client) {
  const anchorIds = ${safeAnchorIdsLiteral};
  const [spot, onchain, chartsList] = await Promise.all([
    client.simple.price.get({ vs_currencies: 'usd', ids: ${safeIdCsvLiteral}, include_24hr_change: true }),
    client.onchain.networks.tokens.multi.getAddresses(${safeMintCsvLiteral}, {
      network: 'solana',
      include: 'top_pools'
    }),
    Promise.all(
      anchorIds.map(async (id) => {
        try {
          const c = await client.coins.marketChart.get(id, { vs_currency: 'usd', days: '4' });
          return [id, c.prices || []];
        } catch {
          return [id, []];
        }
      })
    )
  ]);
  return { spot, onchain, charts: Object.fromEntries(chartsList) };
}
`;

  const execHeaders = { ...baseHeaders };
  if (sessionId) execHeaders['mcp-session-id'] = sessionId;

  const tExec = Date.now();
  const execRes = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: execHeaders,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'execute',
        arguments: {
          intent: 'Fetch USD spot reference prices, Solana DEX pool reserves, and weekend NYSE Friday close anchors',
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
      endpoint,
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
      endpoint,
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

  const nyseCloseById = {};
  for (const [id, pts] of Object.entries(data.charts || {})) {
    const closePx = extractLastNyseSessionCloseUsd(pts);
    if (closePx !== null) nyseCloseById[id] = closePx;
  }

  const anchorNote = fetchWeekendAnchors ? ` + marketChart(${Object.keys(nyseCloseById).length} NYSE close anchors)` : '';
  trace.push({
    step: 'mcp.tools/call(execute)',
    endpoint,
    status: 200,
    latencyMs: execLatency,
    detail: `simple.price.get(${refIds.length} ids) + onchain.networks.tokens.multi(${tokens.length} Solana mints)${anchorNote}`
  });

  return {
    source: endpoint === PRO_MCP_ENDPOINT ? 'coingecko-pro-mcp' : 'coingecko-mcp',
    endpoint,
    spotById: data.spot || {},
    nyseCloseById,
    tokens
  };
}

async function queryViaProRestFallback(mints, refIds, nyseAnchorIds, fetchWeekendAnchors, apiKey, trace) {
  validateCatalogInputs(mints, refIds, nyseAnchorIds);
  const headers = { 'x-cg-pro-api-key': apiKey, accept: 'application/json' };
  const t0 = Date.now();
  const [spotRes, onchainRes, chartEntries] = await Promise.all([
    fetchWithTimeout(
      `${PRO_REST_BASE}/simple/price?vs_currencies=usd&include_24hr_change=true&ids=${encodeURIComponent(refIds.join(','))}`,
      { headers }
    ),
    fetchWithTimeout(
      `${PRO_REST_BASE}/onchain/networks/solana/tokens/multi/${encodeURIComponent(mints.join(','))}?include=top_pools`,
      { headers }
    ),
    Promise.all(
      (fetchWeekendAnchors ? nyseAnchorIds : []).map(async (id) => {
        try {
          const r = await fetchWithTimeout(
            `${PRO_REST_BASE}/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=4`,
            { headers }
          );
          if (!r.ok) return [id, null];
          const j = await r.json();
          return [id, extractLastNyseSessionCloseUsd(j.prices || [])];
        } catch {
          return [id, null];
        }
      })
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
  const nyseCloseById = {};
  for (const [id, px] of chartEntries) {
    if (px !== null) nyseCloseById[id] = px;
  }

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
    nyseCloseById,
    tokens
  };
}

export async function fetchMarketSnapshot(mints, refIds, { nyseAnchorIds = [] } = {}) {
  const weekendRegime = isNyseWeekendClosureUtc(new Date());
  validateCatalogInputs(mints, refIds, nyseAnchorIds);
  const cacheKey = `${mints.join(',')}|${refIds.join(',')}|w:${weekendRegime ? 1 : 0}`;
  const now = Date.now();
  const cachedEntry = cache.get(cacheKey);
  if (cachedEntry && now - cachedEntry.ts < CACHE_TTL_MS) {
    return {
      ...cachedEntry.data,
      cached: true,
      cacheAgeSec: Math.round((now - cachedEntry.ts) / 1000)
    };
  }

  if (inflight.has(cacheKey)) {
    return inflight.get(cacheKey);
  }

  const task = (async () => {
    const trace = [];
    const apiKey = getServerApiKey();
    let result;

    if (apiKey) {
      try {
        result = await queryViaCoinGeckoMcp(mints, refIds, nyseAnchorIds, weekendRegime, trace, {
          endpoint: PRO_MCP_ENDPOINT,
          apiKey
        });
      } catch (proMcpErr) {
        trace.push({
          step: 'mcp.pro_fallback_trigger',
          endpoint: PRO_MCP_ENDPOINT,
          status: 0,
          latencyMs: 0,
          detail: proMcpErr.message
        });
        try {
          result = await queryViaCoinGeckoMcp(mints, refIds, nyseAnchorIds, weekendRegime, trace, {
            endpoint: PUBLIC_MCP_ENDPOINT
          });
        } catch (pubMcpErr) {
          trace.push({
            step: 'mcp.fallback_trigger',
            endpoint: PUBLIC_MCP_ENDPOINT,
            status: 0,
            latencyMs: 0,
            detail: pubMcpErr.message
          });
          result = await queryViaProRestFallback(mints, refIds, nyseAnchorIds, weekendRegime, apiKey, trace);
        }
      }
    } else {
      result = await queryViaCoinGeckoMcp(mints, refIds, nyseAnchorIds, weekendRegime, trace, {
        endpoint: PUBLIC_MCP_ENDPOINT
      });
    }

    const onchainByMint = {};
    for (const t of result.tokens) {
      if (t.address) onchainByMint[t.address] = t;
    }

    const snapshot = {
      source: result.source,
      endpoint: result.endpoint,
      fetchedAt: new Date().toISOString(),
      nyseWeekendRegime: weekendRegime,
      cached: false,
      cacheAgeSec: 0,
      trace,
      spotById: result.spotById,
      nyseCloseById: result.nyseCloseById || {},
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
