import { evaluateSoV } from '../lib/sovOracle.mjs';
import { renderVerdictCardSvg } from '../lib/card.mjs';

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
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD, OPTIONS');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const amountUsd = url.searchParams.has('amountUsd') ? Number(url.searchParams.get('amountUsd')) : 5000;
    const mandate = url.searchParams.get('mandate') || 'balanced';

    const verdict = await evaluateSoV({ amountUsd, mandate });
    const svg = renderVerdictCardSvg(verdict);

    res.statusCode = 200;
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=60');
    res.end(req.method === 'HEAD' ? undefined : svg);
  } catch (err) {
    const isClientErr = err?.statusCode === 400;
    res.statusCode = isClientErr ? 400 : 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const msg = isClientErr ? err.message : 'Upstream market feed temporarily unavailable';
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ error: msg }));
  }
}
