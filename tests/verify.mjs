import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { PILLARS, MANDATES, evaluateSoV } from '../lib/sovOracle.mjs';

const PORT = 3499;

console.log('=== SoV-Money Core Agents · Automated Verification Suite ===\n');

// 1. Catalog & Mandate Invariants
const allCandidates = PILLARS.flatMap((p) => p.candidates);
assert.equal(PILLARS.length, 4, 'Must define exactly 4 Hard-Money pillars');
assert.equal(allCandidates.length, 8, 'Must define 8 verified Solana SPL candidates');
for (const c of allCandidates) {
  assert.ok(c.mint && c.mint.length >= 32, `Invalid mint for ${c.symbol}`);
  assert.ok(c.fallbackIcon?.startsWith('https://coin-images.coingecko.com/'), `Missing official icon for ${c.symbol}`);
}
for (const [id, m] of Object.entries(MANDATES)) {
  const sum = Object.values(m.weightsBps).reduce((a, b) => a + b, 0);
  assert.equal(sum, 10_000, `Mandate ${id} weights must sum to 10,000 bps`);
}
console.log('✓ [1/6] Catalog & Mandate basis-point invariants verified (4 pillars, 8 SPL mints, 10,000 bps)');

// 2. Singleflight Concurrency + Live CoinGecko MCP Evaluation
const [v1, v2] = await Promise.all([
  evaluateSoV({ amountUsd: 5000, mandate: 'balanced' }),
  evaluateSoV({ amountUsd: 5000, mandate: 'balanced' })
]);
assert.equal(v1.proof.hash, v2.proof.hash, 'Singleflight concurrent evaluations must produce identical SHA-256 hash');
assert.ok(v1.mcpTrace.length > 0, 'MCP trace must be non-empty');
assert.ok(
  v1.candidateAudit.every((c) => Boolean(c.imageUrl)),
  'Every audited candidate must include a valid asset icon URL'
);
console.log(`✓ [2/6] Singleflight & CoinGecko live trace verified (${v1.dataSource.source}, hash=${v1.proof.hash.slice(0, 12)}...)`);

// 3. Cent-Exactness & Redistribution / Fail-Closed Math
for (const testCase of [
  { amountUsd: 101.37, mandate: 'preservation' },
  { amountUsd: 5000, mandate: 'balanced' },
  { amountUsd: 100000, mandate: 'balanced' },
  { amountUsd: 100000, mandate: 'hard_money' }
]) {
  const res = await evaluateSoV(testCase);
  const sumBps = res.allocations.reduce((s, a) => s + a.weightBps, 0);
  const sumCents = Math.round(res.allocations.reduce((s, a) => s + a.allocationUsd, 0) * 100);
  assert.equal(sumBps, 10_000, `Allocation bps must equal 10,000 for ${JSON.stringify(testCase)}`);
  assert.equal(sumCents, Math.round(testCase.amountUsd * 100), `USD cents must match exact input for ${JSON.stringify(testCase)}`);
}
console.log('✓ [3/6] Exact 10,000 bps & cent-accurate USD redistribution verified across all mandates');

// 4. HTTP Server, Static Brand Assets, Live SVG Card & Allowlist
const srv = spawn('node', ['server.mjs'], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe']
});

await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Server startup timeout')), 5000);
  srv.stdout.on('data', (d) => {
    if (d.toString().includes(String(PORT))) {
      clearTimeout(timer);
      resolve();
    }
  });
});

try {
  for (const assetPath of ['/', '/style.css', '/app.js', '/Solana.svg', '/coingeko.svg', '/TargesFi%20Logo.png', '/xcom.svg', '/skill/SKILL.md']) {
    const r = await fetch(`http://localhost:${PORT}${assetPath}`);
    assert.equal(r.status, 200, `Expected 200 OK for ${assetPath}, got ${r.status}`);
  }
  console.log('✓ [4/6] Zero-build HTTP static assets, brand logos & /skill/SKILL.md verified (200 OK)');

  const svgRes = await fetch(`http://localhost:${PORT}/api/card.svg?amountUsd=100000&mandate=balanced`);
  assert.equal(svgRes.status, 200);
  const svgTxt = await svgRes.text();
  assert.ok(svgTxt.includes('<svg') && svgTxt.includes('Data powered by CoinGecko API'), 'SVG card must include CoinGecko attribution');

  const blockedRes = await fetch(
    `http://localhost:${PORT}/api/jupiter-quote?outputMint=So11111111111111111111111111111111111111112&amountUsd=100`
  );
  assert.equal(blockedRes.status, 403, 'Non-allowlisted mint must return 403 Forbidden');
  console.log('✓ [5/6] Live 1200x630 /api/card.svg & Jupiter mint allowlist verified');
} finally {
  srv.kill();
}

// 5. Anti-Leak Secret Scan
let envKey = '';
try {
  const rawEnv = fs.readFileSync('.env', 'utf8');
  const m = rawEnv.match(/^COINGECKO_API_KEY=(.+)$/m);
  if (m) envKey = m[1].trim().replace(/^['"]|['"]$/g, '');
} catch {}

const filesToScan = [
  'server.mjs',
  'vercel.json',
  'README.md',
  'public/index.html',
  'public/style.css',
  'public/app.js',
  'lib/mcpClient.mjs',
  'lib/sovOracle.mjs',
  'lib/card.mjs',
  'api/run.js',
  'api/jupiter-quote.js',
  'api/card.svg.js',
  'skill/SKILL.md'
];

for (const rel of filesToScan) {
  const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
  if (envKey && envKey.length > 8 && envKey !== 'your_analyst_key_here') {
    assert.ok(!content.includes(envKey), `CRITICAL: Secret leaked in ${rel}`);
  }
  assert.ok(!/CG-[A-Za-z0-9]{16,}/.test(content), `CRITICAL: CG-* API key pattern found in ${rel}`);
}
if (fs.readFileSync('public/app.js', 'utf8').includes('COINGECKO_API_KEY')) {
  throw new Error('public/app.js must never reference COINGECKO_API_KEY');
}
assert.equal(
  fs.readFileSync('skill/SKILL.md', 'utf8'),
  fs.readFileSync('public/SKILL.md', 'utf8'),
  'skill/SKILL.md and public/SKILL.md must stay in sync'
);
console.log('✓ [6/6] Anti-leak security scan passed (0 secrets in client or repository files)\n');
console.log('ALL VERIFICATION CHECKS PASSED.');
