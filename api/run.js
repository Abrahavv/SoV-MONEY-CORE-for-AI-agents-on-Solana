import { evaluateSoV } from '../lib/sovOracle.mjs';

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

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  try {
    let amountUsd = 5000;
    let mandate = 'balanced';
    let bypassCache = false;

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      amountUsd = body.amountUsd ?? amountUsd;
      mandate = body.mandate ?? mandate;
      bypassCache = Boolean(body.bypassCache);
    } else if (req.method === 'GET') {
      const url = new URL(req.url, 'http://localhost');
      if (url.searchParams.has('amountUsd')) amountUsd = Number(url.searchParams.get('amountUsd'));
      if (url.searchParams.has('mandate')) mandate = url.searchParams.get('mandate');
      bypassCache = url.searchParams.get('bypassCache') === '1';
    } else {
      res.statusCode = 405;
      res.end(JSON.stringify({ error: 'Method not allowed' }));
      return;
    }

    const verdict = await evaluateSoV({ amountUsd, mandate, bypassCache });
    res.statusCode = 200;
    res.end(JSON.stringify(verdict));
  } catch (err) {
    res.statusCode = err.statusCode === 413 ? 413 : 400;
    const msg = err instanceof SyntaxError ? 'Invalid JSON payload' : (err.message || 'Oracle evaluation failed');
    res.end(JSON.stringify({ error: msg }));
  }
}
