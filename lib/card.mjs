function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtCompact(n) {
  const v = Number(n || 0);
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(2)}`;
}

function fmtExactHeroUsd(n) {
  const cents = Math.round(Number(n || 0) * 100);
  const digits = cents % 100 === 0 ? 0 : 2;
  return '$' + (cents / 100).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

export function renderVerdictCardSvg(verdict) {
  const statusColor =
    verdict.status === 'APPROVED_FULL'
      ? '#14F195'
      : verdict.status === 'FAIL_CLOSED_USDC'
        ? '#EF4444'
        : '#F5E727';

  const barX = 64;
  const barY = 300;
  const barW = 1072;
  let offset = barX;

  const barSegs = verdict.allocations
    .map((a) => {
      const rawW = (a.weightBps / 10000) * barW;
      const w = Math.max(0, Math.min(barX + barW - offset, Math.max(4, rawW - 4)));
      const rect = `<rect x="${offset.toFixed(1)}" y="${barY}" width="${w.toFixed(1)}" height="24" rx="5" fill="${esc(a.pillarColor)}"/>`;
      offset += rawW;
      return rect;
    })
    .join('');

  const rows = verdict.allocations
    .slice(0, 5)
    .map((a, idx) => {
      const y = 362 + idx * 36;
      const isUsdc = a.pillarId === 'usdc_fallback';
      const spreadTxt = isUsdc
        ? '0.00% peg'
        : `${a.spreadBps > 0 ? '+' : ''}${(a.spreadBps / 100).toFixed(2)}% spread`;
      const compactPillar = a.pillarId === 'usdc_fallback' ? 'USDC Overflow Reserve' : a.pillarLabel;
      return `
      <rect x="64" y="${y - 16}" width="11" height="11" rx="3" fill="${esc(a.pillarColor)}"/>
      <text x="86" y="${y - 6}" fill="#ffffff" font-size="17" font-weight="700" font-family="JetBrains Mono,monospace">${esc(a.symbol)}</text>
      <text x="188" y="${y - 6}" fill="#8b929e" font-size="14.5" font-family="Inter,system-ui,sans-serif">${esc(compactPillar)}</text>
      <text x="540" y="${y - 6}" text-anchor="end" fill="#ffffff" font-size="16" font-weight="600" font-family="JetBrains Mono,monospace">${(a.weightBps / 100).toFixed(2)}%</text>
      <text x="760" y="${y - 6}" text-anchor="end" fill="#ffffff" font-size="16" font-family="JetBrains Mono,monospace">$${Number(a.allocationUsd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</text>
      <text x="955" y="${y - 6}" text-anchor="end" fill="#22c55e" font-size="14.5" font-family="JetBrains Mono,monospace">${esc(spreadTxt)}</text>
      <text x="1136" y="${y - 6}" text-anchor="end" fill="#8b929e" font-size="14.5" font-family="JetBrains Mono,monospace">${a.topPoolLiquidityUsd ? `${fmtCompact(a.topPoolLiquidityUsd)} pool` : 'Native Reserve'}</text>`;
    })
    .join('');

  const absSpreadBps = verdict.summary.weightedAbsSpreadBps ?? Math.abs(verdict.summary.weightedSpreadBps || 0);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#07080a"/>
  <rect x="24" y="24" width="1152" height="582" rx="14" fill="#0d0f13" stroke="#1c2028" stroke-width="2"/>

  <text x="64" y="76" fill="#8b929e" font-size="14" letter-spacing="2" font-family="JetBrains Mono,monospace">TARGETSFI RESEARCH · DETERMINISTIC HARD-MONEY ORACLE</text>
  <rect x="936" y="54" width="200" height="30" rx="6" fill="#13161c" stroke="${statusColor}" stroke-width="1.5"/>
  <text x="1036" y="74" text-anchor="middle" fill="${statusColor}" font-size="12" font-weight="700" font-family="JetBrains Mono,monospace">${esc(verdict.status)}</text>

  <text x="64" y="132" fill="#ffffff" font-size="40" font-weight="700" font-family="Inter,system-ui,sans-serif">SoV-Money Core Agents</text>
  <text x="64" y="166" fill="#8b929e" font-size="17" font-family="Inter,system-ui,sans-serif">Mandate: ${esc(verdict.mandate.label)} · Solana 3-Gate Fail-Closed Treasury Allocation · Exec Buffer: ${((verdict.estimatedCostModel?.totalExecutionBufferBps ?? 75) / 100).toFixed(2)}%</text>

  <text x="64" y="218" fill="#8b929e" font-size="13" font-family="JetBrains Mono,monospace">PROTECTED CAPITAL</text>
  <text x="64" y="268" fill="#ffffff" font-size="44" font-weight="700" font-family="JetBrains Mono,monospace">${esc(fmtExactHeroUsd(verdict.amountUsd))}</text>

  <rect x="440" y="200" width="220" height="76" rx="8" fill="#13161c" stroke="#1c2028"/>
  <text x="458" y="224" fill="#8b929e" font-size="11" font-family="JetBrains Mono,monospace">SOLANA POOL DEPTH</text>
  <text x="458" y="258" fill="#14F195" font-size="24" font-weight="700" font-family="JetBrains Mono,monospace">${fmtCompact(verdict.summary.totalTrackedPoolLiquidityUsd)}</text>

  <rect x="676" y="200" width="220" height="76" rx="8" fill="#13161c" stroke="#1c2028"/>
  <text x="694" y="224" fill="#8b929e" font-size="11" font-family="JetBrains Mono,monospace">MEAN ABS SPREAD</text>
  <text x="694" y="258" fill="#38BDF8" font-size="24" font-weight="700" font-family="JetBrains Mono,monospace">${(absSpreadBps / 100).toFixed(2)}%</text>

  <rect x="912" y="200" width="224" height="76" rx="8" fill="#13161c" stroke="#1c2028"/>
  <text x="930" y="224" fill="#8b929e" font-size="11" font-family="JetBrains Mono,monospace">MAX POOL IMPACT</text>
  <text x="930" y="258" fill="#F5E727" font-size="24" font-weight="700" font-family="JetBrains Mono,monospace">${(verdict.summary.maxImpactBps / 100).toFixed(2)}%</text>

  <rect x="${barX}" y="${barY}" width="${barW}" height="24" rx="5" fill="#181c24"/>
  ${barSegs}
  ${rows}

  <line x1="64" y1="544" x2="1136" y2="544" stroke="#1c2028" stroke-width="1"/>
  <text x="64" y="576" fill="#8b929e" font-size="13" font-family="JetBrains Mono,monospace">PROOF SHA-256: ${esc(verdict.proof.hash.slice(0, 32))}...</text>
  <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">
    <text x="1136" y="576" text-anchor="end" fill="#ffffff" font-size="13" font-weight="600" font-family="JetBrains Mono,monospace">Data powered by CoinGecko API × Solana</text>
  </a>
</svg>`;
}
