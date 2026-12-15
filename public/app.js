const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
const DEVNET_RPCS = ['https://api.devnet.solana.com'];
const MAINNET_RPCS = ['https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'];

function getRpcList(network) {
  const base = network === 'devnet' ? DEVNET_RPCS : MAINNET_RPCS;
  try {
    const custom = new URLSearchParams(window.location.search).get(network === 'devnet' ? 'devnetRpc' : 'rpc');
    if (custom && /^https:\/\/[^\s"'<>]+$/i.test(custom.trim())) {
      return [custom.trim(), ...base];
    }
  } catch {}
  return base;
}

async function solanaRpcPost(rpcUrls, method, params, timeoutMs = 8000) {
  let lastErr = new Error(`Solana RPC ${method} failed`);
  for (const url of rpcUrls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) {
        lastErr = new Error(`RPC HTTP ${res.status}`);
        continue;
      }
      const data = await res.json();
      if (data.error) {
        lastErr = new Error(data.error.message || 'RPC error');
        continue;
      }
      return data.result;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
    }
  }
  throw lastErr;
}

async function broadcastSignedBytes(rpcUrls, signedBytes) {
  let binary = '';
  for (let i = 0; i < signedBytes.length; i++) binary += String.fromCharCode(signedBytes[i]);
  const b64 = btoa(binary);
  return solanaRpcPost(
    rpcUrls,
    'sendTransaction',
    [b64, { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 3 }],
    12_000
  );
}

async function confirmSignatureWithTimeout(rpcUrls, signature, lastValidBlockHeight = null, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  const maxAttempts = Math.max(1, Math.ceil(timeoutMs / 1500));
  for (let attempt = 0; attempt < maxAttempts && Date.now() < deadline; attempt++) {
    try {
      const statusRes = await solanaRpcPost(
        rpcUrls,
        'getSignatureStatuses',
        [[signature], { searchTransactionHistory: true }],
        6000
      );
      const st = statusRes?.value?.[0];
      if (st) {
        if (st.err) {
          throw new Error(`Transaction failed onchain: ${JSON.stringify(st.err)}`);
        }
        if (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized') {
          return st.confirmationStatus;
        }
      }
      if (lastValidBlockHeight != null) {
        const curHeight = await solanaRpcPost(rpcUrls, 'getBlockHeight', [{ commitment: 'confirmed' }], 5000);
        if (Number.isFinite(curHeight) && curHeight > lastValidBlockHeight) {
          throw new Error(`Transaction blockhash expired (height ${curHeight} > ${lastValidBlockHeight})`);
        }
      }
    } catch (e) {
      if (String(e.message || '').startsWith('Transaction ')) throw e;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error('Confirmation timed out after 45s — inspect signature on Solscan');
}

function isUserWalletRejection(err) {
  const msg = String(err?.message || '');
  return err?.code === 4001 || /user rejected|rejected the request|cancelled|canceled|declined/i.test(msg);
}

const PILLAR_COLORS = {
  btc: '#F7931A',
  gold: '#F5E727',
  treasury: '#38BDF8',
  equities: '#14F195',
  usdc_fallback: '#2775CA'
};

const MANDATE_BASE_WEIGHTS = {
  preservation: [
    { id: 'btc', label: 'Bitcoin', bps: 1500, color: '#F7931A' },
    { id: 'gold', label: 'Tokenized Gold', bps: 3500, color: '#F5E727' },
    { id: 'treasury', label: 'US Treasuries', bps: 4000, color: '#38BDF8' },
    { id: 'equities', label: 'Equities', bps: 1000, color: '#14F195' }
  ],
  balanced: [
    { id: 'btc', label: 'Bitcoin', bps: 3000, color: '#F7931A' },
    { id: 'gold', label: 'Tokenized Gold', bps: 2500, color: '#F5E727' },
    { id: 'treasury', label: 'US Treasuries', bps: 2500, color: '#38BDF8' },
    { id: 'equities', label: 'Equities', bps: 2000, color: '#14F195' }
  ],
  hard_money: [
    { id: 'btc', label: 'Bitcoin', bps: 5500, color: '#F7931A' },
    { id: 'gold', label: 'Tokenized Gold', bps: 3500, color: '#F5E727' },
    { id: 'treasury', label: 'US Treasuries', bps: 1000, color: '#38BDF8' }
  ]
};

function hydrateInitialUrlState() {
  try {
    const qs = new URLSearchParams(window.location.search);
    const rawAmt = Number(qs.get('amount') ?? qs.get('amountUsd'));
    const rawMandate = qs.get('mandate');
    const rawChart = qs.get('chart');
    return {
      amountUsd: Number.isFinite(rawAmt) && rawAmt >= 10 && rawAmt <= 10_000_000 ? rawAmt : 5000,
      mandate: rawMandate && Object.prototype.hasOwnProperty.call(MANDATE_BASE_WEIGHTS, rawMandate) ? rawMandate : 'balanced',
      chartMode: rawChart === 'real' ? 'real' : 'capacity'
    };
  } catch {
    return { amountUsd: 5000, mandate: 'balanced', chartMode: 'capacity' };
  }
}

const initialUrlState = hydrateInitialUrlState();

const state = {
  amountUsd: initialUrlState.amountUsd,
  mandate: initialUrlState.mandate,
  chartMode: initialUrlState.chartMode,
  verdict: null,
  wallet: null // { name, icon, pubkey, kind: 'standard'|'legacy', standardWallet, standardAccount, legacyProvider, unsubscribe }
};

// Solana Wallet Standard registry (zero-build discovery for Phantom, Solflare, Backpack, Brave, Jupiter, etc.)
const standardWallets = new Map();

function registerStandardWallet(wallet) {
  if (!wallet || !wallet.name || !wallet.features) return;
  const isSolana =
    (Array.isArray(wallet.chains) && wallet.chains.some((c) => String(c).startsWith('solana:'))) ||
    Boolean(wallet.features['solana:signTransaction']) ||
    Boolean(wallet.features['solana:signAndSendTransaction']);
  if (!isSolana) return;
  standardWallets.set(wallet.name.toLowerCase(), wallet);
}

function initWalletStandardDiscovery() {
  const api = Object.freeze({
    register(...wallets) {
      wallets.forEach(registerStandardWallet);
      return () => {};
    }
  });
  window.addEventListener('wallet-standard:register-wallet', (event) => {
    if (typeof event?.detail === 'function') event.detail(api);
  });
  try {
    window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api }));
  } catch {}
}

initWalletStandardDiscovery();

function getDetectedWallets() {
  const list = [];
  const seen = new Set();

  for (const w of standardWallets.values()) {
    const key = w.name.toLowerCase();
    seen.add(key);
    list.push({
      id: `std:${key}`,
      name: w.name,
      icon: w.icon || '',
      kind: 'standard',
      standardWallet: w
    });
  }

  const legacyCandidates = [
    { name: 'Phantom', provider: window.phantom?.solana },
    { name: 'Solflare', provider: window.solflare },
    { name: 'Backpack', provider: window.backpack?.solana },
    { name: 'Brave Wallet', provider: window.braveSolana },
    { name: 'Injected Solana', provider: window.solana }
  ];

  for (const c of legacyCandidates) {
    if (!c.provider || typeof c.provider.connect !== 'function') continue;
    const key = c.name.toLowerCase();
    if (seen.has(key)) continue;
    if (c.name === 'Injected Solana' && list.length > 0) continue;
    seen.add(key);
    list.push({
      id: `leg:${key}`,
      name: c.name,
      icon: '',
      kind: 'legacy',
      legacyProvider: c.provider
    });
  }

  return list;
}

function encodeBase58(bytes) {
  if (!bytes || bytes.length === 0) return '';
  const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let x = BigInt('0x' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''));
  let out = '';
  for (let step = 0; step < 128 && x > 0n; step++) {
    out = ALPHABET[Number(x % 58n)] + out;
    x /= 58n;
  }
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) out = '1' + out;
  return out;
}

let toastTimer = null;

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHttpsUrl(u) {
  if (typeof u !== 'string') return '';
  const trimmed = u.trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(trimmed) ? trimmed : '';
}

function sanitizeWalletIconUrl(u) {
  if (typeof u !== 'string') return '';
  const trimmed = u.trim();
  if (/^https:\/\/[^\s"'<>]+$/i.test(trimmed)) return trimmed;
  if (/^data:image\/(png|webp|jpeg|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return trimmed;
  return '';
}

// Declarative capture-phase fallback for broken asset icons (zero inline JS onerror attributes)
document.addEventListener(
  'error',
  (e) => {
    const el = e.target;
    if (el && el.tagName === 'IMG' && el.dataset && el.dataset.assetImg === '1') {
      el.remove();
    }
  },
  true
);

function fmtUsd(val, decimals = 2) {
  if (val == null || !Number.isFinite(Number(val))) return '—';
  return '$' + Number(val).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

function fmtExactHeroUsd(val) {
  if (val == null || !Number.isFinite(Number(val))) return '—';
  const cents = Math.round(Number(val) * 100);
  return fmtUsd(cents / 100, cents % 100 === 0 ? 0 : 2);
}

function formatAtomicUnits(rawAtomic, decimals, displayDecimals) {
  try {
    const raw = BigInt(String(rawAtomic || '0'));
    const base = 10n ** BigInt(decimals);
    const whole = raw / base;
    const frac = raw % base;
    const fracStr = frac.toString().padStart(decimals, '0').slice(0, displayDecimals).padEnd(displayDecimals, '0');
    return `${whole.toLocaleString('en-US')}.${fracStr}`;
  } catch {
    return (Number(rawAtomic || 0) / 10 ** decimals).toFixed(displayDecimals);
  }
}

function fmtCompactUsd(val) {
  if (val == null || !Number.isFinite(Number(val))) return '—';
  const n = Number(val);
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

function fmtBpsPct(bps, signed = false) {
  if (bps == null || !Number.isFinite(Number(bps))) return '—';
  const pct = Number(bps) / 100;
  const sign = signed && pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

function showError(msg) {
  const el = document.getElementById('errorBanner');
  if (!msg) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.textContent = msg;
  el.hidden = false;
}

function renderAssetIconHtml(symbol, imageUrl, borderColor) {
  const safeSym = escHtml(symbol);
  const initials = safeSym.slice(0, 3);
  const ringStyle = borderColor ? `style="border-color:${escHtml(borderColor)}"` : '';
  const safeImg = sanitizeHttpsUrl(imageUrl);
  if (!safeImg) {
    return `<span class="asset-icon-wrap" ${ringStyle}><span class="asset-fallback">${initials}</span></span>`;
  }
  return `<span class="asset-icon-wrap" ${ringStyle}><img class="asset-icon" src="${escHtml(safeImg)}" alt="${safeSym}" loading="lazy" data-asset-img="1" /><span class="asset-fallback">${initials}</span></span>`;
}

function buildCardUrl() {
  const activeAmount = state.verdict?.amountUsd ?? state.amountUsd;
  const activeMandate = state.verdict?.mandate?.id ?? state.mandate;
  const qs = new URLSearchParams({
    amountUsd: String(activeAmount),
    mandate: activeMandate
  });
  return `/api/card.svg?${qs}`;
}

function simulateAllocationAtAmount(v, testAmountUsd) {
  const baseSegs = MANDATE_BASE_WEIGHTS[v.mandate.id] || MANDATE_BASE_WEIGHTS.balanced;
  const baseWeights = {};
  for (const s of baseSegs) baseWeights[s.id] = s.bps;

  const minPoolUsd = v.gatesConfig?.MIN_POOL_LIQUIDITY_USD ?? 250_000;
  const maxImpactBps = v.gatesConfig?.MAX_POOL_IMPACT_BPS ?? 200;
  const capCentsByPillar = {};
  for (const s of baseSegs) {
    const eligible = v.candidateAudit
      .filter((c) => c.pillarId === s.id && (c.eligibleForCap ?? (c.gates.spread && c.gates.security && (c.topPoolLiquidityUsd || 0) >= minPoolUsd)))
      .sort(
        (a, b) =>
          b.topPoolLiquidityUsd - a.topPoolLiquidityUsd ||
          Math.abs(a.spreadBps ?? 9999) - Math.abs(b.spreadBps ?? 9999)
      );
    capCentsByPillar[s.id] =
      eligible.length > 0
        ? (eligible[0].maxSafeAllocCents ?? Math.floor((eligible[0].topPoolLiquidityUsd * maxImpactBps) / 100))
        : 0;
  }

  const totalCents = Math.round(testAmountUsd * 100);
  const allocCents = { btc: 0, gold: 0, treasury: 0, equities: 0, usdc_fallback: 0 };
  const capped = new Set();
  let uncapped = baseSegs.map((s) => s.id).filter((id) => capCentsByPillar[id] > 0);
  let remainingCents = totalCents;

  for (let pass = 0; pass < 4 && remainingCents > 0 && uncapped.length > 0; pass++) {
    const wSum = uncapped.reduce((s, id) => s + (baseWeights[id] || 0), 0);
    if (wSum <= 0) break;

    const desired = {};
    const overCap = [];
    for (const id of uncapped) {
      const d = Math.floor((remainingCents * baseWeights[id]) / wSum);
      desired[id] = d;
      if (d >= capCentsByPillar[id]) overCap.push(id);
    }

    if (overCap.length > 0) {
      for (const id of overCap) {
        allocCents[id] = capCentsByPillar[id];
        remainingCents -= capCentsByPillar[id];
        capped.add(id);
      }
      uncapped = uncapped.filter((id) => !capped.has(id));
    } else {
      let used = 0;
      const remainders = [];
      for (const id of uncapped) {
        allocCents[id] = desired[id];
        used += desired[id];
        remainders.push({ id, frac: (remainingCents * baseWeights[id]) / wSum - desired[id] });
      }
      remainders.sort((a, b) => b.frac - a.frac);
      let dust = remainingCents - used;
      for (const { id } of remainders) {
        if (dust <= 0) break;
        if (capCentsByPillar[id] - allocCents[id] >= 1) {
          allocCents[id] += 1;
          dust -= 1;
        }
      }
      remainingCents = dust;
      break;
    }
  }

  if (remainingCents > 0) allocCents.usdc_fallback = remainingCents;

  const keys = Object.keys(allocCents);
  const outBps = {};
  const outUsd = {};
  const floors = keys.map((k) => (totalCents > 0 ? Math.floor((allocCents[k] * 10000) / totalCents) : 0));
  const fracs = keys
    .map((k, i) => ({ i, frac: totalCents > 0 ? (allocCents[k] * 10000) / totalCents - floors[i] : 0 }))
    .sort((a, b) => b.frac - a.frac);
  let rem = totalCents > 0 ? 10000 - floors.reduce((s, v) => s + v, 0) : 0;
  for (const f of fracs) {
    if (rem <= 0) break;
    floors[f.i] += 1;
    rem -= 1;
  }
  keys.forEach((k, i) => {
    outBps[k] = floors[i];
    outUsd[k] = allocCents[k] / 100;
  });
  const maxCapUsd = Object.values(capCentsByPillar).reduce((s, c) => s + c, 0) / 100;
  return { bps: outBps, usd: outUsd, maxCapUsd };
}

function renderSteppedCapacityChart(v) {
  const host = document.getElementById('waffle-chart');
  if (!host) return;

  const binCount = 54;
  const scaleMaxUsd = v.amountUsd > 300_000 ? Math.min(10_000_000, Math.ceil(v.amountUsd / 100_000) * 100_000) : 300_000;
  const minLog = Math.log10(100);
  const maxLog = Math.log10(scaleMaxUsd);
  const bins = Array.from({ length: binCount }, (_, i) => {
    const ratio = i / (binCount - 1);
    const amt = Math.round(10 ** (minLog + ratio * (maxLog - minLog)));
    const sim = simulateAllocationAtAmount(v, amt);
    return { amt, w: sim.bps, usd: sim.usd, maxCapUsd: sim.maxCapUsd };
  });

  const W = 1120;
  const H = 260;
  const padL = 24;
  const padR = 24;
  const padT = 22;
  const padB = 42;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const binW = chartW / binCount;
  const isRealCap = state.chartMode === 'real';
  const maxHardCapUsd = bins[0]?.maxCapUsd ?? 0;

  const stackOrder = [
    { key: 'equities', label: 'Equities (NVDAx/SPYx)', color: '#14F195', opacity: 1 },
    { key: 'treasury', label: 'US Treasuries (USDY)', color: '#38BDF8', opacity: 1 },
    { key: 'gold', label: 'Tokenized Gold (GLDx/XAUt0)', color: '#F5E727', opacity: 1 },
    { key: 'btc', label: 'Bitcoin (cbBTC/WBTC)', color: '#F7931A', opacity: 1 },
    { key: 'usdc_fallback', label: 'USDC Overflow (>2% Pool Cap)', color: '#2775CA', opacity: 0.52 }
  ];

  // Current selected amount marker index
  const clampedAmt = Math.max(100, Math.min(scaleMaxUsd, v.amountUsd));
  const markerRatio = (Math.log10(clampedAmt) - minLog) / (maxLog - minLog);
  const markerX = padL + markerRatio * chartW;

  const barsSvg = bins
    .map((b, i) => {
      const x = padL + i * binW;
      // In 'real' mode use sqrt USD scaling so small & large pools show organic stepped plateau (like ORE)
      const totalBarH = isRealCap
        ? Math.max(4, Math.sqrt(b.amt / scaleMaxUsd) * chartH)
        : Math.max(4, ((Math.log10(b.amt) - minLog) / (maxLog - minLog)) * chartH);

      let curY = padT + chartH;
      const rects = stackOrder
        .map((layer) => {
          const bps = b.w[layer.key] || 0;
          if (bps <= 0) return '';
          const h = (bps / 10000) * totalBarH;
          curY -= h;
          const opAttr = layer.opacity < 1 ? ` fill-opacity="${layer.opacity}"` : '';
          return `<rect x="${x.toFixed(2)}" y="${curY.toFixed(2)}" width="${(binW + 0.35).toFixed(2)}" height="${(h + 0.3).toFixed(2)}" fill="${layer.color}"${opAttr}/>`;
        })
        .join('');

      const summary = stackOrder
        .filter((l) => b.w[l.key] > 0)
        .map((l) => `${l.label.split(' ')[0]} ${(b.w[l.key] / 100).toFixed(1)}%`)
        .join(' · ');

      return `<g class="step-bin" data-bin-amount="${b.amt}"><title>${fmtCompactUsd(b.amt)}: ${escHtml(summary)} — Click to run oracle</title>${rects}</g>`;
    })
    .join('');

  const ceilingLineSvg = isRealCap && maxHardCapUsd > 0 && maxHardCapUsd < scaleMaxUsd
    ? (() => {
        const capH = Math.sqrt(maxHardCapUsd / scaleMaxUsd) * chartH;
        const capY = padT + chartH - capH;
        return `
        <line x1="${padL}" y1="${capY.toFixed(1)}" x2="${W - padR}" y2="${capY.toFixed(1)}" stroke="#14F195" stroke-width="1" stroke-dasharray="4,4" opacity="0.7"/>
        <text x="${padL + 6}" y="${(capY - 5).toFixed(1)}" fill="#14F195" font-size="10" font-family="JetBrains Mono,monospace">2% Hard-Money Ceiling (${fmtCompactUsd(maxHardCapUsd)})</text>`;
      })()
    : '';

  const fmtTick = (t) => (t >= 1_000_000 ? `$${(t / 1_000_000).toFixed(1).replace(/\.0$/, '')}M` : t >= 1000 ? `$${t / 1000}K` : `$${t}`);
  const ticks = scaleMaxUsd > 300_000
    ? [100, 1000, 10000, 100000, 300000, 1000000, scaleMaxUsd].filter((t, i, arr) => t <= scaleMaxUsd && arr.indexOf(t) === i)
    : [100, 500, 1000, 5000, 25000, 100000, 300000];
  const ticksSvg = ticks
    .map((t) => {
      const r = (Math.log10(t) - minLog) / (maxLog - minLog);
      const x = padL + r * chartW;
      return `
      <line x1="${x.toFixed(1)}" y1="${padT + chartH}" x2="${x.toFixed(1)}" y2="${padT + chartH + 5}" stroke="#2c323e" stroke-width="1"/>
      <text x="${x.toFixed(1)}" y="${padT + chartH + 20}" text-anchor="middle" fill="#8b929e" font-size="11" font-family="JetBrains Mono,monospace">${fmtTick(t)}</text>`;
    })
    .join('');

  const pillW = 74;
  const pillX = Math.max(padL, Math.min(W - padR - pillW, markerX - pillW / 2));
  const markerLabel =
    v.amountUsd >= 1_000_000
      ? `$${(v.amountUsd / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
      : v.amountUsd >= 1000
        ? `$${(v.amountUsd / 1000).toFixed(v.amountUsd >= 10000 ? 0 : 1).replace(/\.0$/, '')}K`
        : `$${Math.round(v.amountUsd)}`;

  const legendHtml = stackOrder
    .map(
      (l) =>
        `<span class="waffle-legend-item"><span class="w-swatch" style="background:${l.color};border-radius:50%"></span>${escHtml(l.label)}</span>`
    )
    .join('');

  host.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Stepped Hard-Money Capacity and Safety Gate Chart">
      ${barsSvg}
      ${ceilingLineSvg}
      <line x1="${padL}" y1="${padT + chartH}" x2="${W - padR}" y2="${padT + chartH}" stroke="#2c323e" stroke-width="1"/>
      ${ticksSvg}
      <line x1="${markerX.toFixed(1)}" y1="${padT}" x2="${markerX.toFixed(1)}" y2="${padT + chartH}" stroke="#ffffff" stroke-width="1.3" stroke-dasharray="3,3" opacity="0.85"/>
      <rect x="${pillX.toFixed(1)}" y="${padT + chartH + 6}" width="${pillW}" height="20" rx="5" fill="#ffffff"/>
      <text x="${(pillX + pillW / 2).toFixed(1)}" y="${padT + chartH + 20}" text-anchor="middle" fill="#07080a" font-size="11" font-weight="700" font-family="JetBrains Mono,monospace">${escHtml(markerLabel)}</text>
    </svg>
    <div class="waffle-legend" style="justify-content:center;margin-top:8px;">${legendHtml}</div>
  `;
}

function renderPillarStackedChart(v) {
  const host = document.getElementById('pillar-stacked-chart');
  if (!host) return;
  const w = 480;
  const barW = 480;
  let offset = 0;

  const segs = v.allocations
    .map((a) => {
      const rawW = (a.weightBps / 10000) * barW;
      const segW = Math.max(0, Math.min(barW - offset, Math.max(2, rawW - 2)));
      const rect = `<rect x="${offset.toFixed(1)}" y="6" width="${segW.toFixed(1)}" height="14" rx="3" fill="${escHtml(a.pillarColor)}"/>`;
      offset += rawW;
      return rect;
    })
    .join('');

  const legend = v.allocations
    .map((a, idx) => {
      const y = 42 + idx * 23;
      const compactLabel = a.pillarId === 'usdc_fallback' ? 'USDC Overflow Reserve' : a.pillarLabel;
      return `
      <rect x="0" y="${y - 9}" width="9" height="9" rx="2" fill="${escHtml(a.pillarColor)}"/>
      <text x="16" y="${y}" fill="#ffffff" font-size="12" font-weight="700" font-family="JetBrains Mono,monospace">${escHtml(a.symbol)}</text>
      <text x="80" y="${y}" fill="#8b929e" font-size="11.5" font-family="JetBrains Mono,monospace">${escHtml(compactLabel)}</text>
      <text x="386" y="${y}" text-anchor="end" fill="#ffffff" font-size="11.5" font-family="JetBrains Mono,monospace">${fmtUsd(a.allocationUsd)}</text>
      <text x="${w}" y="${y}" text-anchor="end" fill="#14F195" font-size="11.5" font-weight="600" font-family="JetBrains Mono,monospace">${(a.weightBps / 100).toFixed(2)}%</text>`;
    })
    .join('');

  const h = 34 + v.allocations.length * 23 + 8;
  host.innerHTML = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Approved Hard-Money weights">${segs}${legend}</svg>`;
}

function renderPoolDepthChart(v) {
  const host = document.getElementById('pool-depth-chart');
  if (!host) return;

  const sorted = [...v.candidateAudit].sort((a, b) => b.topPoolLiquidityUsd - a.topPoolLiquidityUsd);
  const maxPool = Math.max(1_000_000, ...sorted.map((c) => c.topPoolLiquidityUsd || 0));

  const rowH = 28;
  const padTop = 10;
  const width = 620;
  const labelW = 68;
  const barX = labelW + 8;
  const barMaxW = 350;
  const height = padTop + sorted.length * rowH + 18;

  const minFloorX = barX + (250_000 / maxPool) * barMaxW;

  const rowsSvg = sorted
    .map((c, idx) => {
      const y = padTop + idx * rowH;
      const w = Math.max(c.topPoolLiquidityUsd > 0 ? 3 : 0, (c.topPoolLiquidityUsd / maxPool) * barMaxW);
      const barColor = c.gates.liquidity ? c.pillarColor : '#565d6a';
      const impactTxt =
        c.impactBps == null || c.impactBps >= 99999
          ? 'DRY'
          : c.impactBps > 99_900
            ? '>999% imp'
            : `${(c.impactBps / 100).toFixed(2)}% imp`;
      return `
      <g>
        <title>${escHtml(c.symbol)} (${escHtml(c.topPoolName || 'No pool')}): ${fmtCompactUsd(c.topPoolLiquidityUsd)}</title>
        <text x="0" y="${y + 16}" fill="#ffffff" font-size="11.5" font-weight="600" font-family="JetBrains Mono,monospace">${escHtml(c.symbol)}</text>
        <rect x="${barX}" y="${y + 5}" width="${barMaxW}" height="13" rx="3" fill="#181c24"/>
        <rect x="${barX}" y="${y + 5}" width="${w.toFixed(1)}" height="13" rx="3" fill="${escHtml(barColor)}"/>
        <text x="${barX + barMaxW + 10}" y="${y + 16}" fill="#ffffff" font-size="11" font-family="JetBrains Mono,monospace">${fmtCompactUsd(c.topPoolLiquidityUsd)}</text>
        <text x="${width}" y="${y + 16}" text-anchor="end" fill="${c.gates.liquidity ? '#22c55e' : '#ef4444'}" font-size="10.5" font-family="JetBrains Mono,monospace">${impactTxt}</text>
      </g>`;
    })
    .join('');

  const floorLabelX = Math.min(width - 72, minFloorX + 4);
  host.innerHTML = `
  <svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Solana Pool Depth Chart">
    ${rowsSvg}
    <line x1="${minFloorX.toFixed(1)}" y1="4" x2="${minFloorX.toFixed(1)}" y2="${height - 14}" stroke="#ef4444" stroke-width="1.2" stroke-dasharray="3,3"/>
    <text x="${floorLabelX.toFixed(1)}" y="${height - 2}" fill="#ef4444" font-size="9.5" font-family="JetBrains Mono,monospace">$250K Floor</text>
  </svg>`;
}

function renderSpreadRadarChart(v) {
  const host = document.getElementById('spread-radar-chart');
  if (!host) return;

  const rowH = 28;
  const padTop = 10;
  const width = 500;
  const labelW = 64;
  const trackX = labelW + 8;
  const trackW = 310;
  const centerX = trackX + trackW / 2;
  const maxAbsBps = 200; // ±2.00% chart scale
  const safeHalfW = (150 / maxAbsBps) * (trackW / 2);
  const height = padTop + v.candidateAudit.length * rowH + 18;

  const rowsSvg = v.candidateAudit
    .map((c, idx) => {
      const y = padTop + idx * rowH;
      if (c.spreadBps === null) {
        return `
        <g>
          <text x="0" y="${y + 16}" fill="#8b929e" font-size="11.5" font-weight="600" font-family="JetBrains Mono,monospace">${escHtml(c.symbol)}</text>
          <rect x="${trackX}" y="${y + 6}" width="${trackW}" height="11" rx="3" fill="#181c24"/>
          <text x="${width}" y="${y + 16}" text-anchor="end" fill="#ef4444" font-size="11" font-family="JetBrains Mono,monospace">NO FEED</text>
        </g>`;
      }
      const clamped = Math.max(-maxAbsBps, Math.min(maxAbsBps, c.spreadBps));
      const barW = Math.max(3, (Math.abs(clamped) / maxAbsBps) * (trackW / 2));
      const barX = clamped >= 0 ? centerX : centerX - barW;
      const color = Math.abs(c.spreadBps) <= 150 ? c.pillarColor : '#ef4444';
      return `
      <g>
        <text x="0" y="${y + 16}" fill="#ffffff" font-size="11.5" font-weight="600" font-family="JetBrains Mono,monospace">${escHtml(c.symbol)}</text>
        <rect x="${trackX}" y="${y + 6}" width="${trackW}" height="11" rx="3" fill="#181c24"/>
        <rect x="${barX.toFixed(1)}" y="${y + 6}" width="${barW.toFixed(1)}" height="11" rx="2" fill="${escHtml(color)}"/>
        <text x="${width}" y="${y + 16}" text-anchor="end" fill="${Math.abs(c.spreadBps) <= 150 ? '#22c55e' : '#ef4444'}" font-size="11" font-family="JetBrains Mono,monospace">${fmtBpsPct(c.spreadBps, true)}</text>
      </g>`;
    })
    .join('');

  host.innerHTML = `
  <svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="DEX vs Spot Spread Radar">
    <rect x="${(centerX - safeHalfW).toFixed(1)}" y="4" width="${(safeHalfW * 2).toFixed(1)}" height="${height - 18}" fill="rgba(20, 241, 149, 0.05)" stroke="rgba(20, 241, 149, 0.22)" stroke-dasharray="3,3"/>
    <line x1="${centerX}" y1="4" x2="${centerX}" y2="${height - 14}" stroke="#2c323e" stroke-width="1"/>
    ${rowsSvg}
    <text x="${(centerX - safeHalfW).toFixed(1)}" y="${height - 2}" text-anchor="middle" fill="#8b929e" font-size="9.5" font-family="JetBrains Mono,monospace">-1.5%</text>
    <text x="${centerX}" y="${height - 2}" text-anchor="middle" fill="#8b929e" font-size="9.5" font-family="JetBrains Mono,monospace">0.0%</text>
    <text x="${(centerX + safeHalfW).toFixed(1)}" y="${height - 2}" text-anchor="middle" fill="#8b929e" font-size="9.5" font-family="JetBrains Mono,monospace">+1.5%</text>
  </svg>`;
}

function renderVerdict(v) {
  state.verdict = v;
  document.getElementById('app-main')?.classList.remove('is-loading');

  const dot = document.getElementById('mcpStatusDot');
  const statusText = document.getElementById('mcpStatusText');
  dot.className = 'status-dot';
  const isMcpLive = v.dataSource.source === 'coingecko-mcp' || v.dataSource.source === 'coingecko-pro-mcp';
  const mcpLabel = v.dataSource.source === 'coingecko-pro-mcp' ? 'COINGECKO PRO MCP LIVE' : 'COINGECKO MCP LIVE';
  statusText.textContent = isMcpLive
    ? `${mcpLabel}${v.dataSource.cached ? ` (${v.dataSource.cacheAgeSec}S CACHE)` : ''}`
    : 'COINGECKO PRO FALLBACK';

  document.getElementById('updated-at').textContent = `AS OF ${new Date(v.asOfTs).toLocaleTimeString()}`;
  document.getElementById('btn-open-svg').href = buildCardUrl();

  const badge = document.getElementById('verdictBadge');
  badge.textContent = v.status;
  badge.className = `verdict-badge mono ${
    v.status === 'APPROVED_FULL' ? 'full' : v.status === 'FAIL_CLOSED_USDC' ? 'fail' : 'redist'
  }`;

  document.getElementById('heroAmount').textContent = fmtExactHeroUsd(v.amountUsd);
  document.getElementById('heroSubCaption').textContent = `Mandate: ${v.mandate.label} · SHA-256 ${v.proof.hash.slice(0, 16)}...`;

  document.getElementById('kpiPoolDepth').textContent = fmtCompactUsd(v.summary.totalTrackedPoolLiquidityUsd);
  const absSpread = v.summary.weightedAbsSpreadBps ?? Math.abs(v.summary.weightedSpreadBps || 0);
  document.getElementById('kpiWeightedSpread').textContent = fmtBpsPct(absSpread, false);
  document.getElementById('kpiMaxImpact').textContent = `${fmtBpsPct(v.summary.maxImpactBps)} / 2.00%`;

  const citeBadges = v.mcpTrace
    .map((t, idx) => `<a class="cite-link" href="#trace-c${idx + 1}" title="${escHtml(t.step)}: ${escHtml(t.detail)}">[c${idx + 1}]</a>`)
    .join('');

  document.getElementById('editorial-headline').innerHTML = `${escHtml(v.editorialHeadline)} ${citeBadges}`;
  const costBuf = v.estimatedCostModel
    ? ` · Exec Buffer: LP ~${(v.estimatedCostModel.lpFeeBps / 100).toFixed(2)}% + Slippage ≤ ${(v.estimatedCostModel.maxSlippageBps / 100).toFixed(2)}%`
    : '';
  document.getElementById('methodology-note').textContent =
    `SHA-256: ${v.proof.hash} · Source: ${v.dataSource.endpoint}${costBuf}`;

  updateAgentCommands();

  renderSteppedCapacityChart(v);
  renderPillarStackedChart(v);
  renderPoolDepthChart(v);
  renderSpreadRadarChart(v);

  const sumBps = v.allocations.reduce((s, a) => s + a.weightBps, 0);
  document.getElementById('sumBpsPill').textContent = `${sumBps.toLocaleString('en-US')} bps`;

  // Approved Allocations Table with Icons
  document.getElementById('allocationBody').innerHTML = v.allocations
    .map((a) => {
      const redistTag = a.redistributed ? '<span class="redist-tag">REDIST</span>' : '';
      return `
      <tr>
        <td>
          <div class="asset-cell">
            ${renderAssetIconHtml(a.symbol, a.imageUrl, a.pillarColor)}
            <div class="asset-meta">
              <div class="asset-symbol-row">
                <a class="asset-symbol" href="https://solscan.io/token/${encodeURIComponent(a.mint)}" target="_blank" rel="noopener noreferrer">${escHtml(a.symbol)}</a>
                <span class="issuer-tag">${escHtml(a.issuer || 'SPL')}</span>
                ${redistTag}
              </div>
              <span class="asset-sub">${escHtml(a.pillarLabel)}</span>
            </div>
          </div>
        </td>
        <td class="num">${fmtBpsPct(a.weightBps)}</td>
        <td class="num">
          <div><strong>${fmtUsd(a.allocationUsd)}</strong></div>
          ${a.minNetAllocUsd != null && a.pillarId !== 'usdc_fallback' ? `<div class="muted tiny">Net ≥ ${fmtUsd(a.minNetAllocUsd)}</div>` : ''}
        </td>
        <td class="num pos">${fmtBpsPct(a.spreadBps, true)}</td>
        <td class="num">${fmtCompactUsd(a.topPoolLiquidityUsd)}</td>
        <td class="num">${a.impactBps != null ? fmtBpsPct(a.impactBps) : '0.00%'}</td>
      </tr>`;
    })
    .join('');

  const rejBox = document.getElementById('rejectionsBox');
  const rejList = document.getElementById('rejectionsList');
  if (v.rejections.length > 0) {
    rejList.innerHTML = v.rejections
      .map((r) => `<li><strong style="color:${escHtml(r.pillarColor || '#fff')}">[${escHtml(r.pillarLabel)}]</strong> ${escHtml(r.reasons.join(' | '))}</li>`)
      .join('');
    rejBox.hidden = false;
  } else {
    rejBox.hidden = true;
    rejList.innerHTML = '';
  }

  // Full 8-Candidate Audit Matrix with Icons & Pool Links
  document.getElementById('auditBody').innerHTML = v.candidateAudit
    .map((c) => {
      const g1 = `<span class="gate-pill ${c.gates.liquidity ? 'pass' : 'fail'}">${c.gates.liquidity ? 'PASS' : 'FAIL'}</span>`;
      const g2 = `<span class="gate-pill ${c.gates.spread ? 'pass' : 'fail'}">${c.gates.spread ? 'PASS' : 'FAIL'}</span>`;
      const g3 = `<span class="gate-pill ${c.gates.security ? 'pass' : 'fail'}">${c.gates.security ? 'PASS' : 'FAIL'}</span>`;
      const chgCls = c.change24hPct >= 0 ? 'pos' : 'neg';
      const chgTxt = `${c.change24hPct >= 0 ? '+' : ''}${Number(c.change24hPct || 0).toFixed(2)}%`;
      const poolHtml = c.topPoolAddress
        ? `<a class="pool-link" href="https://www.geckoterminal.com/solana/pools/${encodeURIComponent(c.topPoolAddress)}" target="_blank" rel="noopener noreferrer">${fmtCompactUsd(c.topPoolLiquidityUsd)} ↗</a>`
        : fmtCompactUsd(c.topPoolLiquidityUsd);
      const verdictHtml = c.approved
        ? '<span class="pos mono">ELIGIBLE</span>'
        : `<span class="neg mono">${escHtml(c.failures[0] || 'REJECTED')}</span>`;

      return `
      <tr>
        <td>
          <div class="asset-cell">
            ${renderAssetIconHtml(c.symbol, c.imageUrl, c.pillarColor)}
            <div class="asset-meta">
              <div class="asset-symbol-row">
                <a class="asset-symbol" href="https://solscan.io/token/${encodeURIComponent(c.mint)}" target="_blank" rel="noopener noreferrer">${escHtml(c.symbol)}</a>
                <span class="issuer-tag">${escHtml(c.issuer)}</span>
              </div>
              <span class="asset-sub">${escHtml(c.name)}</span>
            </div>
          </div>
        </td>
        <td class="num">${fmtUsd(c.dexPriceUsd, c.dexPriceUsd && c.dexPriceUsd < 10 ? 4 : 2)}</td>
        <td class="num">${fmtUsd(c.refPriceUsd, c.refPriceUsd && c.refPriceUsd < 10 ? 4 : 2)}</td>
        <td class="num ${chgCls}">${chgTxt}</td>
        <td class="num ${c.spreadBps != null && Math.abs(c.spreadBps) <= 150 ? 'pos' : 'neg'}">${fmtBpsPct(c.spreadBps, true)}</td>
        <td class="num">${poolHtml}</td>
        <td>${g1}</td>
        <td>${g2}</td>
        <td>${g3}</td>
        <td>${verdictHtml}</td>
      </tr>`;
    })
    .join('');

  // Live MCP Trace with [c1], [c2] citations
  document.getElementById('traceSourceMeta').textContent = v.dataSource.endpoint;
  document.getElementById('traceList').innerHTML = v.mcpTrace
    .map(
      (t, idx) => `
      <div class="trace-row" id="trace-c${idx + 1}">
        <span><span class="cite-link" style="margin-left:0;margin-right:6px">[c${idx + 1}]</span><span class="accent-green">${escHtml(t.step)}</span></span>
        <span>${escHtml(t.detail)}</span>
        <span class="${t.status === 200 ? 'pos' : 'warn'}">HTTP ${escHtml(t.status)}</span>
        <span class="num">${escHtml(t.latencyMs)}ms</span>
      </div>`
    )
    .join('');

  // Solana Proof & Jupiter controls
  document.getElementById('memoPayloadBox').textContent = v.proof.memoPayload;
  document.getElementById('fullHashBox').textContent = v.proof.hash;
  document.getElementById('signMemoBtn').disabled = false;
  document.getElementById('fetchQuotesBtn').disabled = v.status === 'FAIL_CLOSED_USDC';
  document.getElementById('txResultBox').hidden = true;
  document.getElementById('jupiterQuotesList').innerHTML =
    v.status === 'FAIL_CLOSED_USDC'
      ? '<div class="empty-cell mono">Fail-closed to USDC Hold — no swap routes emitted.</div>'
      : '<div class="empty-cell mono">Click "Fetch Live Jupiter Mainnet Routes" to quote approved legs.</div>';
}

let activeOracleAbortController = null;
let activeQuotesAbortController = null;

async function runOracle() {
  if (activeOracleAbortController) activeOracleAbortController.abort();
  if (activeQuotesAbortController) {
    activeQuotesAbortController.abort();
    activeQuotesAbortController = null;
  }
  const controller = new AbortController();
  activeOracleAbortController = controller;

  showError('');
  const runBtn = document.getElementById('runOracleBtn');
  runBtn.disabled = true;
  runBtn.textContent = 'Querying MCP...';
  document.getElementById('mcpStatusDot').className = 'status-dot warn';
  document.getElementById('mcpStatusText').textContent = 'QUERYING COINGECKO MCP...';

  try {
    const amountVal = Number(document.getElementById('amountInput').value);
    state.amountUsd = amountVal;
    const res = await fetch('/api/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amountUsd: amountVal, mandate: state.mandate }),
      signal: controller.signal
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    if (activeOracleAbortController === controller) {
      syncControlsAndUrl();
      renderVerdict(data);
    }
  } catch (err) {
    if (err?.name === 'AbortError') return;
    document.getElementById('app-main')?.classList.remove('is-loading');
    document.getElementById('mcpStatusDot').className = 'status-dot err';
    document.getElementById('mcpStatusText').textContent = 'MCP ERROR';
    showError(err.message);
  } finally {
    if (activeOracleAbortController === controller) {
      runBtn.disabled = false;
      runBtn.textContent = 'Run Oracle ⟶';
    }
  }
}

function updateWalletUi() {
  const connectBtn = document.getElementById('connectWalletBtn');
  const box = document.getElementById('walletConnectedBox');
  const addrText = document.getElementById('walletAddrText');
  const iconEl = document.getElementById('walletActiveIcon');

  if (!state.wallet) {
    connectBtn.hidden = false;
    box.hidden = true;
    return;
  }

  const pk = state.wallet.pubkey;
  connectBtn.hidden = true;
  box.hidden = false;
  addrText.textContent = `${pk.slice(0, 4)}...${pk.slice(-4)}`;
  const safeWalletIcon = sanitizeWalletIconUrl(state.wallet.icon);
  if (safeWalletIcon) {
    iconEl.src = safeWalletIcon;
    iconEl.hidden = false;
  } else {
    iconEl.hidden = true;
  }
}

function openWalletModal() {
  const modal = document.getElementById('wallet-modal');
  const listEl = document.getElementById('walletList');
  const wallets = getDetectedWallets();

  if (wallets.length === 0) {
    listEl.innerHTML = `
      <a class="wallet-option" href="https://phantom.app/" target="_blank" rel="noopener noreferrer">
        <span class="wallet-option-left"><span>Phantom</span></span>
        <span class="pill">Install ↗</span>
      </a>
      <a class="wallet-option" href="https://solflare.com/" target="_blank" rel="noopener noreferrer">
        <span class="wallet-option-left"><span>Solflare</span></span>
        <span class="pill">Install ↗</span>
      </a>
      <a class="wallet-option" href="https://backpack.app/" target="_blank" rel="noopener noreferrer">
        <span class="wallet-option-left"><span>Backpack</span></span>
        <span class="pill">Install ↗</span>
      </a>`;
  } else {
    listEl.innerHTML = wallets
      .map(
        (w, idx) => `
      <button class="wallet-option" data-wallet-idx="${idx}" type="button">
        <span class="wallet-option-left">
          ${sanitizeWalletIconUrl(w.icon) ? `<img class="wallet-option-icon" src="${escHtml(sanitizeWalletIconUrl(w.icon))}" alt="" />` : '<span class="wallet-option-icon mono" style="display:inline-flex;align-items:center;justify-content:center;font-size:11px">◎</span>'}
          <span>${escHtml(w.name)}</span>
        </span>
        <span class="wallet-detected-badge">DETECTED</span>
      </button>`
      )
      .join('');

    listEl.querySelectorAll('[data-wallet-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = wallets[Number(btn.dataset.walletIdx)];
        if (chosen) connectSelectedWallet(chosen);
      });
    });
  }

  modal.hidden = false;
}

async function connectSelectedWallet(entry) {
  showError('');
  try {
    if (entry.kind === 'standard') {
      const w = entry.standardWallet;
      const connectFeature = w.features['standard:connect'];
      if (!connectFeature) throw new Error(`${w.name} does not expose standard:connect`);
      const res = await connectFeature.connect();
      const account = res?.accounts?.[0] || w.accounts?.[0];
      if (!account?.address) throw new Error('No account returned by wallet');

      let unsubscribe = null;
      const eventsFeature = w.features['standard:events'];
      if (eventsFeature && typeof eventsFeature.on === 'function') {
        unsubscribe = eventsFeature.on('change', ({ accounts }) => {
          if (!accounts || accounts.length === 0) {
            state.wallet = null;
            updateWalletUi();
            showToast(`${w.name} disconnected`);
          } else if (state.wallet) {
            state.wallet.standardAccount = accounts[0];
            state.wallet.pubkey = accounts[0].address;
            updateWalletUi();
          }
        });
      }

      state.wallet = {
        name: w.name,
        icon: w.icon || '',
        pubkey: account.address,
        kind: 'standard',
        standardWallet: w,
        standardAccount: account,
        legacyProvider: null,
        unsubscribe
      };
    } else {
      const p = entry.legacyProvider;
      const resp = await p.connect();
      const pk = (resp?.publicKey || p.publicKey)?.toString();
      if (!pk) throw new Error('No publicKey returned by wallet');

      const onDisc = () => {
        state.wallet = null;
        updateWalletUi();
      };
      if (typeof p.on === 'function') p.on('disconnect', onDisc);

      state.wallet = {
        name: entry.name,
        icon: entry.icon || '',
        pubkey: pk,
        kind: 'legacy',
        standardWallet: null,
        standardAccount: null,
        legacyProvider: p,
        unsubscribe: () => {
          if (typeof p.off === 'function') p.off('disconnect', onDisc);
        }
      };
    }

    document.getElementById('wallet-modal').hidden = true;
    updateWalletUi();
    showToast(`Connected ${state.wallet.name} (${state.wallet.pubkey.slice(0, 4)}...${state.wallet.pubkey.slice(-4)})`);
  } catch (err) {
    if (isUserWalletRejection(err)) {
      showToast('Wallet connection cancelled');
    } else {
      showError(`Wallet connection failed: ${err.message}`);
    }
  }
}

async function disconnectWallet() {
  if (!state.wallet) return;
  const w = state.wallet;
  try {
    if (typeof w.unsubscribe === 'function') w.unsubscribe();
    if (w.kind === 'standard') {
      const disc = w.standardWallet?.features?.['standard:disconnect'];
      if (disc && typeof disc.disconnect === 'function') await disc.disconnect();
    } else if (w.legacyProvider && typeof w.legacyProvider.disconnect === 'function') {
      await w.legacyProvider.disconnect();
    }
  } catch {}
  state.wallet = null;
  updateWalletUi();
  showToast('Wallet disconnected');
}

async function requestDevnetAirdrop() {
  if (!state.wallet) {
    openWalletModal();
    showToast('Connect a wallet first to receive Devnet SOL');
    return;
  }
  const btn = document.getElementById('airdropDevnetBtn');
  btn.disabled = true;
  btn.textContent = 'Airdropping...';
  try {
    const devnetRpcs = getRpcList('devnet');
    const web3 = await import('https://esm.sh/@solana/web3.js@1.95.8');
    const connection = new web3.Connection(devnetRpcs[0], 'confirmed');
    const pubkey = new web3.PublicKey(state.wallet.pubkey);
    const { lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
    const sig = await connection.requestAirdrop(pubkey, 0.05 * web3.LAMPORTS_PER_SOL);
    btn.textContent = 'Confirming...';
    await confirmSignatureWithTimeout(devnetRpcs, sig, lastValidBlockHeight, 35_000);
    showToast('Received 0.05 Devnet SOL!');
  } catch (err) {
    showError(`Public Devnet faucet rate-limited (${err.message}). Get free Devnet SOL at https://faucet.solana.com`);
  } finally {
    btn.disabled = false;
    btn.textContent = '+ Devnet SOL';
  }
}

async function signDevnetMemoProof() {
  if (!state.verdict) return;
  if (!state.wallet) {
    openWalletModal();
    showToast('Select a Solana wallet to sign the Devnet Memo Proof');
    return;
  }
  showError('');
  const btn = document.getElementById('signMemoBtn');
  btn.disabled = true;
  btn.textContent = 'Building Devnet Tx...';

  try {
    const devnetRpcs = getRpcList('devnet');
    const web3 = await import('https://esm.sh/@solana/web3.js@1.95.8');
    const connection = new web3.Connection(devnetRpcs[0], 'confirmed');
    const payer = new web3.PublicKey(state.wallet.pubkey);

    const bal = await connection.getBalance(payer);
    if (bal < 5000) {
      throw new Error('0 Devnet SOL on this wallet. Click "+ Devnet SOL" or visit faucet.solana.com first.');
    }

    const memoData = new TextEncoder().encode(state.verdict.proof.memoPayload);
    const ix = new web3.TransactionInstruction({
      keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
      programId: new web3.PublicKey(MEMO_PROGRAM_ID),
      data: memoData
    });

    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
    const tx = new web3.Transaction({ recentBlockhash: blockhash, feePayer: payer }).add(ix);

    btn.textContent = `Awaiting ${state.wallet.name} Signature...`;
    let signature;

    if (state.wallet.kind === 'standard') {
      const sw = state.wallet.standardWallet;
      const acct = state.wallet.standardAccount;
      const signTxFeat = sw.features['solana:signTransaction'];
      const signSendFeat = sw.features['solana:signAndSendTransaction'];
      const serialized = new Uint8Array(
        tx.serialize({ requireAllSignatures: false, verifySignatures: false })
      );

      if (signTxFeat && typeof signTxFeat.signTransaction === 'function') {
        const [signedOut] = await signTxFeat.signTransaction({
          transaction: serialized,
          account: acct
        });
        btn.textContent = 'Broadcasting to Devnet...';
        signature = await broadcastSignedBytes(devnetRpcs, signedOut.signedTransaction);
      } else if (signSendFeat && typeof signSendFeat.signAndSendTransaction === 'function') {
        const [sentOut] = await signSendFeat.signAndSendTransaction({
          transaction: serialized,
          account: acct,
          chain: 'solana:devnet'
        });
        signature =
          typeof sentOut.signature === 'string'
            ? sentOut.signature
            : encodeBase58(sentOut.signature);
      } else {
        throw new Error(`${sw.name} does not support Solana transaction signing`);
      }
    } else {
      const provider = state.wallet.legacyProvider;
      if (typeof provider.signTransaction === 'function') {
        const signed = await provider.signTransaction(tx);
        btn.textContent = 'Broadcasting to Devnet...';
        signature = await broadcastSignedBytes(devnetRpcs, signed.serialize());
      } else {
        const resp = await provider.signAndSendTransaction(tx);
        signature = typeof resp === 'string' ? resp : resp.signature;
      }
    }

    btn.textContent = 'Confirming on Devnet...';
    await confirmSignatureWithTimeout(devnetRpcs, signature, lastValidBlockHeight, 45_000);

    const box = document.getElementById('txResultBox');
    box.innerHTML = `
      <div class="accent-green" style="font-weight:700">✓ PROOF SEALED ON SOLANA DEVNET</div>
      <div style="margin-top:4px">Tx: ${escHtml(signature)}</div>
      <div style="margin-top:6px">
        <a href="https://solscan.io/tx/${encodeURIComponent(signature)}?cluster=devnet" target="_blank" rel="noopener noreferrer">
          Verify Immutable Memo on Solscan Devnet ↗
        </a>
      </div>
    `;
    box.hidden = false;
    showToast('Proof sealed & confirmed on Solana Devnet!');
  } catch (err) {
    if (isUserWalletRejection(err)) {
      showToast('Devnet Memo signature cancelled');
    } else {
      showError(`Solana Devnet Memo: ${err.message}`);
    }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sign Proof on Solana Devnet';
  }
}

async function fetchJupiterQuotes() {
  if (!state.verdict || state.verdict.status === 'FAIL_CLOSED_USDC') return;
  if (activeQuotesAbortController) activeQuotesAbortController.abort();
  const controller = new AbortController();
  activeQuotesAbortController = controller;
  const targetVerdictHash = state.verdict.proof.hash;

  const btn = document.getElementById('fetchQuotesBtn');
  const listEl = document.getElementById('jupiterQuotesList');
  btn.disabled = true;
  btn.textContent = 'Quoting Jupiter Mainnet...';
  listEl.innerHTML = '<div class="empty-cell mono">Fetching live Jupiter routes...</div>';

  try {
    const results = await Promise.all(
      state.verdict.allocations.map(async (alloc) => {
        if (alloc.pillarId === 'usdc_fallback') {
          return { alloc, isHold: true, ok: true, data: null };
        }
        const qs = new URLSearchParams({
          outputMint: alloc.mint,
          amountUsd: String(alloc.allocationUsd),
          slippageBps: '50'
        });
        const res = await fetch(`/api/jupiter-quote?${qs}`, { signal: controller.signal });
        const data = await res.json();
        return { alloc, isHold: false, ok: res.ok, data };
      })
    );

    if (activeQuotesAbortController !== controller || state.verdict?.proof?.hash !== targetVerdictHash) {
      return;
    }

    listEl.innerHTML = results
      .map(({ alloc, isHold, ok, data }) => {
        const icon = renderAssetIconHtml(alloc.symbol, alloc.imageUrl, alloc.pillarColor);
        if (isHold) {
          return `
          <div class="quote-row">
            <div class="quote-left">
              ${icon}
              <div>
                <div class="mono"><strong>${fmtUsd(alloc.allocationUsd)} USDC Reserve Hold</strong></div>
                <div class="muted mono tiny">Overflow above 2% pool cap — stays in native USDC</div>
              </div>
            </div>
            <span class="pill">HOLD</span>
          </div>`;
        }
        if (!ok) {
          return `
          <div class="quote-row">
            <div class="quote-left">
              ${icon}
              <div>
                <div class="mono"><strong>${escHtml(alloc.symbol)}</strong> · ${fmtUsd(alloc.allocationUsd)}</div>
                <div class="neg mono tiny">${escHtml(data.error)}</div>
              </div>
            </div>
            <a class="btn btn-xs" href="https://jup.ag/swap/USDC-${encodeURIComponent(alloc.mint)}" target="_blank" rel="noopener noreferrer">Open Jup ↗</a>
          </div>`;
        }
        const outTokens = formatAtomicUnits(data.outAmount, alloc.decimals, alloc.decimals >= 8 ? 5 : 4);
        const dexes = [...new Set((data.routePlan || []).map((r) => r.dex))].join(' → ') || 'Jupiter Route';
        const impactPct = Number(data.priceImpactPct || 0).toFixed(3);
        const swapUrl = sanitizeHttpsUrl(data.jupiterSwapUrl) || `https://jup.ag/swap/USDC-${encodeURIComponent(alloc.mint)}`;
        return `
        <div class="quote-row">
          <div class="quote-left">
            ${icon}
            <div>
              <div class="mono"><strong>${fmtUsd(alloc.allocationUsd)} → ${escHtml(outTokens)} ${escHtml(alloc.symbol)}</strong></div>
              <div class="muted mono tiny">${escHtml(dexes)} · Impact ${escHtml(impactPct)}% · Slip ≤ 0.50%</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <button class="btn btn-xs btn-primary" type="button" data-sign-swap-mint="${escHtml(alloc.mint)}" data-sign-swap-sym="${escHtml(alloc.symbol)}" data-sign-swap-usd="${escHtml(alloc.allocationUsd)}">Sign Swap Tx</button>
            <a class="btn btn-xs" href="${escHtml(swapUrl)}" target="_blank" rel="noopener noreferrer">Jup UI ↗</a>
          </div>
        </div>`;
      })
      .join('');

    listEl.querySelectorAll('[data-sign-swap-mint]').forEach((swapBtn) => {
      swapBtn.addEventListener('click', () => {
        signMainnetJupiterSwap(
          swapBtn.dataset.signSwapMint,
          swapBtn.dataset.signSwapSym,
          Number(swapBtn.dataset.signSwapUsd),
          swapBtn
        );
      });
    });
  } catch (err) {
    if (err?.name === 'AbortError') return;
    if (activeQuotesAbortController === controller) {
      listEl.innerHTML = `<div class="empty-cell neg mono">${escHtml(err.message)}</div>`;
    }
  } finally {
    if (activeQuotesAbortController === controller) {
      btn.disabled = state.verdict?.status === 'FAIL_CLOSED_USDC';
      btn.textContent = 'Fetch Live Jupiter Mainnet Routes';
    }
  }
}

async function signMainnetJupiterSwap(outputMint, symbol, amountUsd, btnEl) {
  if (!state.wallet) {
    openWalletModal();
    showToast(`Connect a Solana wallet to sign the ${symbol} Mainnet swap`);
    return;
  }
  showError('');
  const origLabel = btnEl.textContent;
  btnEl.disabled = true;
  btnEl.textContent = 'Building Tx...';

  try {
    const res = await fetch('/api/jupiter-swap', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        outputMint,
        amountUsd,
        userPublicKey: state.wallet.pubkey,
        slippageBps: 50
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

    const mainnetRpcs = getRpcList('mainnet');
    const rawBytes = Uint8Array.from(atob(data.swapTransactionBase64), (c) => c.charCodeAt(0));
    btnEl.textContent = 'Awaiting Wallet...';
    let signature;

    if (state.wallet.kind === 'standard') {
      const sw = state.wallet.standardWallet;
      const acct = state.wallet.standardAccount;
      const signSendFeat = sw.features['solana:signAndSendTransaction'];
      const signTxFeat = sw.features['solana:signTransaction'];

      if (signSendFeat && typeof signSendFeat.signAndSendTransaction === 'function') {
        const [sentOut] = await signSendFeat.signAndSendTransaction({
          transaction: rawBytes,
          account: acct,
          chain: 'solana:mainnet'
        });
        signature = typeof sentOut.signature === 'string' ? sentOut.signature : encodeBase58(sentOut.signature);
      } else if (signTxFeat && typeof signTxFeat.signTransaction === 'function') {
        const [signedOut] = await signTxFeat.signTransaction({
          transaction: rawBytes,
          account: acct
        });
        btnEl.textContent = 'Broadcasting...';
        signature = await broadcastSignedBytes(mainnetRpcs, signedOut.signedTransaction);
      } else {
        throw new Error(`${sw.name} does not support Mainnet transaction signing`);
      }
    } else {
      const web3 = await import('https://esm.sh/@solana/web3.js@1.95.8');
      const vtx = web3.VersionedTransaction.deserialize(rawBytes);
      const provider = state.wallet.legacyProvider;
      if (typeof provider.signAndSendTransaction === 'function') {
        const resp = await provider.signAndSendTransaction(vtx);
        signature = typeof resp === 'string' ? resp : resp.signature;
      } else if (typeof provider.signTransaction === 'function') {
        const signed = await provider.signTransaction(vtx);
        btnEl.textContent = 'Broadcasting...';
        signature = await broadcastSignedBytes(mainnetRpcs, signed.serialize());
      } else {
        throw new Error('Connected wallet does not support VersionedTransaction signing');
      }
    }

    btnEl.textContent = 'Confirming...';
    await confirmSignatureWithTimeout(mainnetRpcs, signature, data.lastValidBlockHeight ?? null, 45_000);
    showToast(`Mainnet ${symbol} swap confirmed!`);
    window.open(`https://solscan.io/tx/${encodeURIComponent(signature)}`, '_blank', 'noopener,noreferrer');
  } catch (err) {
    if (isUserWalletRejection(err)) {
      showToast(`Mainnet ${symbol} swap cancelled`);
    } else {
      showError(`Jupiter Mainnet Swap (${symbol}): ${err.message}`);
    }
  } finally {
    btnEl.disabled = false;
    btnEl.textContent = origLabel;
  }
}

// Live 1200x630 Card PNG Export & X Share Modal
function renderPngBlob() {
  return fetch(buildCardUrl())
    .then((r) => r.text())
    .then(
      (svgText) =>
        new Promise((resolve, reject) => {
          const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = 1200;
            canvas.height = 630;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#07080a';
            ctx.fillRect(0, 0, 1200, 630);
            ctx.drawImage(img, 0, 0, 1200, 630);
            URL.revokeObjectURL(url);
            canvas.toBlob((png) => (png ? resolve(png) : reject(new Error('PNG export failed'))), 'image/png');
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('SVG load failed'));
          };
          img.src = url;
        })
    );
}

function copyPngToClipboardSync() {
  if (!navigator.clipboard || !window.ClipboardItem) {
    return Promise.reject(new Error('ClipboardItem unsupported'));
  }
  return navigator.clipboard.write([new ClipboardItem({ 'image/png': renderPngBlob() })]);
}

async function downloadPng() {
  const pngBlob = await renderPngBlob();
  const url = URL.createObjectURL(pngBlob);
  const a = document.createElement('a');
  a.download = `sov-money-core-${state.mandate}-${state.amountUsd}.png`;
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Downloaded ${a.download}`);
}

async function copyEmbed() {
  const snippet = `<img src="${window.location.origin}${buildCardUrl()}" alt="SoV-Money Core Verdict" width="1200" height="630" />`;
  await navigator.clipboard.writeText(snippet);
  showToast('Copied live <img> embed to clipboard');
}

function openMediaModal() {
  if (!state.verdict) return;
  const modal = document.getElementById('card-modal');
  document.getElementById('modal-img').src = buildCardUrl();
  document.getElementById('modal-title').textContent =
    `${state.verdict.mandate.label} · ${fmtExactHeroUsd(state.verdict.amountUsd)} (${state.verdict.status})`;
  const copyBtn = document.getElementById('modal-copy-png');
  copyBtn.textContent = '1. Copy PNG Image';
  modal.hidden = false;

  copyPngToClipboardSync()
    .then(() => {
      copyBtn.textContent = '✓ PNG Copied to Clipboard';
      showToast('PNG copied! Click "2. Open X Composer" and press Ctrl+V');
    })
    .catch(() => {});
}

// Event Listeners
document.querySelectorAll('[data-amount]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-amount]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('amountInput').value = btn.dataset.amount;
    state.amountUsd = Number(btn.dataset.amount);
    syncControlsAndUrl();
    updateAgentCommands();
    runOracle();
  });
});

document.getElementById('amountInput').addEventListener('input', (e) => {
  const val = Number(e.target.value);
  document.querySelectorAll('[data-amount]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.amount) === val);
  });
  if (Number.isFinite(val) && val >= 10 && val <= 10_000_000) {
    state.amountUsd = val;
    updateAgentCommands();
  }
});

document.getElementById('amountInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    syncControlsAndUrl();
    updateAgentCommands();
    runOracle();
  }
});

document.querySelectorAll('[data-mandate]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-mandate]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.mandate = btn.dataset.mandate;
    syncControlsAndUrl();
    updateAgentCommands();
    runOracle();
  });
});

document.querySelectorAll('[data-tab]').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const isDevnet = tab.dataset.tab === 'devnet';
    document.getElementById('tabDevnet').hidden = !isDevnet;
    document.getElementById('tabMainnet').hidden = isDevnet;
  });
});

document.querySelectorAll('[data-chart-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-chart-mode]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.chartMode = btn.dataset.chartMode;
    syncControlsAndUrl();
    if (state.verdict) renderSteppedCapacityChart(state.verdict);
  });
});

document.getElementById('waffle-chart').addEventListener('click', (e) => {
  const g = e.target.closest('[data-bin-amount]');
  if (!g) return;
  const amt = Number(g.dataset.binAmount);
  document.getElementById('amountInput').value = amt;
  document.querySelectorAll('[data-amount]').forEach((b) => b.classList.remove('active'));
  state.amountUsd = amt;
  syncControlsAndUrl();
  updateAgentCommands();
  runOracle();
});

document.getElementById('runOracleBtn').addEventListener('click', runOracle);
document.getElementById('connectWalletBtn').addEventListener('click', openWalletModal);
document.getElementById('disconnectWalletBtn').addEventListener('click', disconnectWallet);
document.getElementById('walletAddrBtn').addEventListener('click', async () => {
  if (!state.wallet) return;
  await navigator.clipboard.writeText(state.wallet.pubkey);
  showToast('Wallet address copied');
});
document.getElementById('wallet-modal-close').addEventListener('click', () => {
  document.getElementById('wallet-modal').hidden = true;
});
document.getElementById('wallet-modal').addEventListener('click', (e) => {
  if (e.target.id === 'wallet-modal') document.getElementById('wallet-modal').hidden = true;
});
document.getElementById('signMemoBtn').addEventListener('click', signDevnetMemoProof);
document.getElementById('airdropDevnetBtn').addEventListener('click', requestDevnetAirdrop);
document.getElementById('fetchQuotesBtn').addEventListener('click', fetchJupiterQuotes);

function updateAgentCommands() {
  const origin = window.location.origin;
  const amt = state.amountUsd || 5000;
  const mnd = state.mandate || 'balanced';
  const elMcp = document.getElementById('cmdMcpAdd');
  const elRest = document.getElementById('cmdRestCurl');
  const elSkill = document.getElementById('cmdSkillInstall');
  if (elMcp) elMcp.textContent = `claude mcp add --transport http sov-money-core ${origin}/api/mcp`;
  if (elRest) {
    elRest.textContent = `curl -sX POST ${origin}/api/run -H "Content-Type: application/json" -d '{"amountUsd":${amt},"mandate":"${mnd}"}'`;
  }
  if (elSkill) {
    elSkill.textContent = `claude mcp add --transport http coingecko https://mcp.api.coingecko.com/mcp && curl -sL ${origin}/skill/SKILL.md -o SKILL.md`;
  }
}

async function testLocalMcpServer() {
  const btn = document.getElementById('testLocalMcpBtn');
  const box = document.getElementById('mcpSelfTestBox');
  btn.disabled = true;
  btn.textContent = 'Running JSON-RPC Handshake...';
  try {
    const t0 = performance.now();
    const initRes = await fetch('/api/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'web-self-test', version: '1.0' } }
      })
    });
    const initJson = await initRes.json();

    const listRes = await fetch('/api/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })
    });
    const listJson = await listRes.json();

    const callRes = await fetch('/api/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'evaluate_hard_money_allocation',
          arguments: { amountUsd: state.amountUsd || 5000, mandate: state.mandate || 'balanced' }
        }
      })
    });
    const callJson = await callRes.json();
    const verdict = JSON.parse(callJson.result.content[0].text);
    const totalMs = Math.round(performance.now() - t0);

    box.innerHTML = `
      <div class="accent-green" style="font-weight:700">✓ /api/mcp STREAMABLE HTTP VERIFIED (${totalMs}ms)</div>
      <div style="margin-top:4px">Server: <strong>${escHtml(initJson.result.serverInfo.name)} v${escHtml(initJson.result.serverInfo.version)}</strong> · Protocol ${escHtml(initJson.result.protocolVersion)} · ${listJson.result.tools.length} Tools Ready</div>
      <div style="margin-top:4px">Live Call Result: <strong>${escHtml(verdict.status)}</strong> · Memo <code>${escHtml(verdict.proof.memoPayload)}</code></div>
    `;
    box.hidden = false;
    showToast('Verified /api/mcp Streamable HTTP server!');
  } catch (err) {
    showError(`/api/mcp test error: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Test Live /api/mcp Handshake ⟶';
  }
}

document.querySelectorAll('[data-agent-tab]').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('[data-agent-tab]').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const mode = tab.dataset.agentTab;
    document.getElementById('agentTabMcp').hidden = mode !== 'mcp';
    document.getElementById('agentTabRest').hidden = mode !== 'rest';
    document.getElementById('agentTabSkill').hidden = mode !== 'skill';
  });
});

document.getElementById('copyMcpCmdBtn')?.addEventListener('click', async () => {
  await navigator.clipboard.writeText(document.getElementById('cmdMcpAdd').textContent);
  showToast('Copied MCP connect command');
});
document.getElementById('copyRestCmdBtn')?.addEventListener('click', async () => {
  await navigator.clipboard.writeText(document.getElementById('cmdRestCurl').textContent);
  showToast('Copied REST cURL command');
});
document.getElementById('copySkillCmdBtn')?.addEventListener('click', async () => {
  await navigator.clipboard.writeText(document.getElementById('cmdSkillInstall').textContent);
  showToast('Copied SKILL.md install command');
});
document.getElementById('testLocalMcpBtn')?.addEventListener('click', testLocalMcpServer);

document.getElementById('btn-share-x').addEventListener('click', openMediaModal);
document.getElementById('modal-close').addEventListener('click', () => {
  document.getElementById('card-modal').hidden = true;
});
document.getElementById('card-modal').addEventListener('click', (e) => {
  if (e.target.id === 'card-modal') document.getElementById('card-modal').hidden = true;
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.getElementById('card-modal').hidden = true;
    document.getElementById('wallet-modal').hidden = true;
  }
});
document.getElementById('modal-copy-png').addEventListener('click', (e) => {
  const btn = e.currentTarget;
  copyPngToClipboardSync()
    .then(() => {
      btn.textContent = '✓ PNG Copied to Clipboard';
      showToast('PNG copied! Press Ctrl+V in X Composer');
    })
    .catch(() => downloadPng());
});
document.getElementById('modal-open-x').addEventListener('click', () => {
  if (!state.verdict) return;
  const text = `${state.verdict.editorialHeadline} Proof SHA-256: ${state.verdict.proof.hash.slice(0, 16)}... @coingecko_api @superteam`;
  window.open(
    `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(window.location.href)}`,
    '_blank',
    'noopener,noreferrer'
  );
});
document.getElementById('modal-download-png').addEventListener('click', downloadPng);
document.getElementById('modal-copy-embed').addEventListener('click', copyEmbed);

function syncControlsAndUrl() {
  const amtInput = document.getElementById('amountInput');
  if (amtInput && Number(amtInput.value) !== state.amountUsd) {
    amtInput.value = String(state.amountUsd);
  }
  document.querySelectorAll('[data-amount]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.amount) === state.amountUsd);
  });
  document.querySelectorAll('[data-mandate]').forEach((b) => {
    b.classList.toggle('active', b.dataset.mandate === state.mandate);
  });
  document.querySelectorAll('[data-chart-mode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.chartMode === state.chartMode);
  });
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('amount', String(state.amountUsd));
    url.searchParams.set('mandate', state.mandate);
    if (state.chartMode === 'real') url.searchParams.set('chart', 'real');
    else url.searchParams.delete('chart');
    window.history.replaceState(null, '', url.toString());
  } catch {}
}

syncControlsAndUrl();
updateAgentCommands();
runOracle();
