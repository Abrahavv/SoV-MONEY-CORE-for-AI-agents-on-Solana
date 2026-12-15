import crypto from 'node:crypto';
import { fetchMarketSnapshot, isNyseWeekendClosureUtc } from './mcpClient.mjs';

export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const USDC_ICON = 'https://coin-images.coingecko.com/coins/images/6319/large/usdc.png?1696506694';

export const GATES = Object.freeze({
  MIN_POOL_LIQUIDITY_USD: 250_000,
  MAX_POOL_IMPACT_BPS: 200, // 2.00% of primary pool
  MAX_SPREAD_BPS: 150       // ±1.50% vs spot / Friday NYSE close anchor
});

export const PILLARS = Object.freeze([
  {
    id: 'btc',
    label: 'Bitcoin',
    color: '#F7931A',
    candidates: [
      {
        symbol: 'cbBTC',
        name: 'Coinbase Wrapped BTC',
        issuer: 'Coinbase',
        mint: 'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij',
        refId: 'bitcoin',
        cgId: 'coinbase-wrapped-btc',
        nyseBacked: false,
        decimals: 8,
        fallbackIcon: 'https://coin-images.coingecko.com/coins/images/40143/large/cbbtc.webp?1726136727'
      },
      {
        symbol: 'WBTC',
        name: 'Wrapped BTC (Wormhole)',
        issuer: 'Wormhole',
        mint: '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh',
        refId: 'bitcoin',
        cgId: 'wrapped-btc-wormhole',
        nyseBacked: false,
        decimals: 8,
        fallbackIcon: 'https://coin-images.coingecko.com/coins/images/23004/large/WBTC_wh_small.png?1696522299'
      }
    ]
  },
  {
    id: 'gold',
    label: 'Tokenized Gold',
    color: '#F5E727',
    candidates: [
      {
        symbol: 'XAUt0',
        name: 'Tether Gold (XAUt0)',
        issuer: 'Tether',
        mint: 'AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P',
        refId: 'tether-gold',
        cgId: 'tether-gold-tokens',
        nyseBacked: false,
        decimals: 6,
        fallbackIcon: 'https://coin-images.coingecko.com/coins/images/66560/large/XAUt0_Token_Icon_Gold.png?1749747942'
      },
      {
        symbol: 'GLDx',
        name: 'Gold xStock (GLDx)',
        issuer: 'xStocks',
        mint: 'Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re',
        refId: 'gold-xstock',
        cgId: 'gold-xstock',
        nyseBacked: true,
        decimals: 8,
        fallbackIcon: 'https://coin-images.coingecko.com/coins/images/66699/large/Ticker_GLD__Company_Name_Gold__size_200x200_2x.png?1750267259'
      }
    ]
  },
  {
    id: 'treasury',
    label: 'US Treasuries',
    color: '#38BDF8',
    candidates: [
      {
        symbol: 'USDY',
        name: 'Ondo US Dollar Yield',
        issuer: 'Ondo',
        mint: 'A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6',
        refId: 'ondo-us-dollar-yield',
        cgId: 'ondo-us-dollar-yield',
        nyseBacked: false,
        decimals: 6,
        fallbackIcon: 'https://coin-images.coingecko.com/coins/images/31700/large/usdy_%281%29.png?1696530524'
      },
      {
        symbol: 'SGOVx',
        name: 'iShares 0-3M Treasury xStock',
        issuer: 'xStocks',
        mint: 'XsYD72ntjj7ZwoFDZCDmN2gamTcLpnywqvG7PQN5vCN',
        refId: 'ishares-0-3-month-treasury-bond-etf-xstock',
        cgId: 'ishares-0-3-month-treasury-bond-etf-xstock',
        nyseBacked: true,
        decimals: 8,
        fallbackIcon: 'https://coin-images.coingecko.com/coins/images/102176344/large/SGOVx.png?1787822621'
      }
    ]
  },
  {
    id: 'equities',
    label: 'Blue-Chip Equities',
    color: '#14F195',
    candidates: [
      {
        symbol: 'SPYx',
        name: 'S&P 500 xStock',
        issuer: 'xStocks',
        mint: 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W',
        refId: 'sp500-xstock',
        cgId: 'sp500-xstock',
        nyseBacked: true,
        decimals: 8,
        fallbackIcon: 'https://coin-images.coingecko.com/coins/images/66695/large/Ticker_SPX__Company_Name_SP500__size_200x200_2x.png?1750266819'
      },
      {
        symbol: 'NVDAx',
        name: 'NVIDIA xStock',
        issuer: 'xStocks',
        mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
        refId: 'nvidia-xstock',
        cgId: 'nvidia-xstock',
        nyseBacked: true,
        decimals: 8,
        fallbackIcon: 'https://coin-images.coingecko.com/coins/images/55633/large/Ticker_NVDA__Company_Name_NVIDIA_Corp__size_200x200_2x.png?1746862704'
      }
    ]
  }
]);

export const MANDATES = Object.freeze({
  preservation: {
    id: 'preservation',
    label: 'Pure Preservation',
    weightsBps: { btc: 1500, gold: 3500, treasury: 4000, equities: 1000 }
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced SoV',
    weightsBps: { btc: 3000, gold: 2500, treasury: 2500, equities: 2000 }
  },
  hard_money: {
    id: 'hard_money',
    label: 'Hard-Money BTC/Gold',
    weightsBps: { btc: 5500, gold: 3500, treasury: 1000, equities: 0 }
  }
});

export const ALLOWED_OUTPUT_MINTS = new Set(
  PILLARS.flatMap((p) => p.candidates.map((c) => c.mint))
);

function validationError(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

function fmtExactUsd(val) {
  const cents = Math.round(Number(val) * 100);
  const digits = cents % 100 === 0 ? 0 : 2;
  return '$' + (cents / 100).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

function evaluateCandidate(candidate, pillar, targetUsd, snapshot) {
  const onchain = snapshot.onchainByMint[candidate.mint] || null;
  const spotEntry = snapshot.spotById[candidate.refId] ?? snapshot.spotById[candidate.cgId] ?? null;
  const spotRefUsd = Number(spotEntry?.usd ?? 0);
  const rawChg = spotEntry?.usd_24h_change ?? onchain?.topPool?.priceChange24h ?? 0;
  const change24hPct = Number.isFinite(Number(rawChg)) ? Number(rawChg) : 0;
  const dexPriceUsd = onchain?.dexPriceUsd ?? null;

  // Dual-anchor reference logic:
  // 1) Independent 24/7 global spot (bitcoin, tether-gold) or global CEX+DEX VWAP during weekday market hours
  // 2) During NYSE weekend closure (Fri >= 21:00 UTC -> Mon < 14:30 UTC), NYSE-backed ETFs/equities ALSO enforce
  //    drift <= ±1.50% against Friday's <= 21:00 UTC NYSE close from CoinGecko marketChart (catching synchronized CEX+DEX weekend markups)
  const weekendActive =
    snapshot.nyseWeekendRegime !== undefined
      ? Boolean(snapshot.nyseWeekendRegime)
      : isNyseWeekendClosureUtc(new Date(snapshot.fetchedAt || Date.now()));
  const nyseCloseUsd =
    candidate.nyseBacked && weekendActive
      ? Number(snapshot.nyseCloseById?.[candidate.cgId] ?? snapshot.nyseCloseById?.[candidate.refId] ?? 0)
      : 0;

  const venueSpreadBps =
    spotRefUsd > 0 && dexPriceUsd != null && dexPriceUsd > 0
      ? Math.round(((dexPriceUsd - spotRefUsd) / spotRefUsd) * 10_000)
      : null;

  const nyseCloseSpreadBps =
    nyseCloseUsd > 0 && dexPriceUsd != null && dexPriceUsd > 0
      ? Math.round(((dexPriceUsd - nyseCloseUsd) / nyseCloseUsd) * 10_000)
      : null;

  let refPriceUsd = spotRefUsd > 0 ? spotRefUsd : null;
  let spreadBps = venueSpreadBps;
  let refAnchorType =
    candidate.refId !== candidate.cgId ? 'global-24h7-spot' : 'global-cex-dex-vwap';
  const missingWeekendAnchor = Boolean(candidate.nyseBacked && weekendActive && nyseCloseUsd <= 0);

  if (missingWeekendAnchor) {
    refPriceUsd = null;
    spreadBps = null;
    refAnchorType = 'nyse-friday-close-missing';
  } else if (
    nyseCloseSpreadBps !== null &&
    (venueSpreadBps === null || Math.abs(nyseCloseSpreadBps) > Math.abs(venueSpreadBps))
  ) {
    refPriceUsd = nyseCloseUsd;
    spreadBps = nyseCloseSpreadBps;
    refAnchorType = 'nyse-friday-21utc-close';
  }

  const topPoolLiquidityUsd = Number(onchain?.topPool?.reserveUsd ?? 0);
  const totalReserveUsd = Number(onchain?.totalReserveUsd ?? 0);
  const volume24hUsd = Number(onchain?.volume24hUsd ?? 0);
  const topPoolName = onchain?.topPool?.name || null;
  const hasMinPool = topPoolLiquidityUsd >= GATES.MIN_POOL_LIQUIDITY_USD;
  const maxSafeAllocCents = hasMinPool
    ? Math.floor((topPoolLiquidityUsd * GATES.MAX_POOL_IMPACT_BPS) / 100)
    : 0;
  const maxSafeAllocUsd = maxSafeAllocCents / 100;

  const impactBps = topPoolLiquidityUsd > 0
    ? Math.round((targetUsd / topPoolLiquidityUsd) * 10_000)
    : 999_999;

  const failures = [];

  // Gate 1: Primary pool >= $250K (and check impact vs targetUsd)
  const gateLiquidityPass = hasMinPool && impactBps <= GATES.MAX_POOL_IMPACT_BPS;
  if (!hasMinPool) {
    failures.push(`LIQUIDITY_LOW: pool $${Math.round(topPoolLiquidityUsd).toLocaleString('en-US')} < $250,000`);
  } else if (impactBps > GATES.MAX_POOL_IMPACT_BPS) {
    failures.push(`CAPPED_AT_2PCT: target ${fmtExactUsd(targetUsd)} > 2% cap (${fmtExactUsd(maxSafeAllocUsd)})`);
  }

  // Gate 2: Spread <= ±1.50% vs active reference anchor (global spot / VWAP & Friday NYSE close on weekends)
  const gateSpreadPass = !missingWeekendAnchor && spreadBps !== null && Math.abs(spreadBps) <= GATES.MAX_SPREAD_BPS;
  if (missingWeekendAnchor) {
    failures.push('MISSING_NYSE_CLOSE_ANCHOR: weekend NYSE close anchor unavailable (fail-closed)');
  } else if (spreadBps === null) {
    failures.push('MISSING_PRICE_DATA: no verified spot or DEX price');
  } else if (Math.abs(spreadBps) > GATES.MAX_SPREAD_BPS) {
    const anchorTag = refAnchorType === 'nyse-friday-21utc-close' ? ' vs Friday NYSE close' : '';
    failures.push(`SPREAD_WIDE: ${(spreadBps / 100).toFixed(2)}% exceeds ±1.50%${anchorTag}`);
  }

  // Gate 3: Onchain Verification & Reserve Integrity (verified CoinGecko listing, active volume, reserve >= $250K)
  const hasVerifiedCgId = Boolean(onchain?.cgId);
  const gateSecurityPass =
    Boolean(onchain) &&
    hasVerifiedCgId &&
    Boolean(topPoolName) &&
    volume24hUsd > 0 &&
    totalReserveUsd >= GATES.MIN_POOL_LIQUIDITY_USD;
  if (!gateSecurityPass) {
    if (volume24hUsd <= 0) {
      failures.push('SECURITY_INACTIVE: zero 24h DEX volume');
    } else if (!hasVerifiedCgId) {
      failures.push('SECURITY_UNVERIFIED: token missing verified CoinGecko coin ID');
    } else {
      failures.push('SECURITY_THIN_RESERVE: unverified pool or reserve < $250k');
    }
  }

  const eligibleForCap = hasMinPool && gateSpreadPass && gateSecurityPass;

  return {
    pillarId: pillar.id,
    pillarLabel: pillar.label,
    pillarColor: pillar.color,
    symbol: candidate.symbol,
    name: candidate.name,
    issuer: candidate.issuer,
    mint: candidate.mint,
    decimals: onchain?.decimals ?? candidate.decimals,
    imageUrl: onchain?.imageUrl || candidate.fallbackIcon,
    refId: candidate.refId,
    cgId: onchain?.cgId || null,
    refAnchorType,
    refPriceUsd,
    dexPriceUsd,
    change24hPct,
    spreadBps,
    venueSpreadBps,
    nyseCloseSpreadBps,
    topPoolName,
    topPoolAddress: onchain?.topPool?.address || null,
    topPoolIsQuoteToken: Boolean(onchain?.topPool?.isQuoteToken),
    topPoolIsUsdPaired: Boolean(onchain?.topPool?.isUsdPaired),
    topPoolLiquidityUsd,
    maxSafeAllocCents,
    maxSafeAllocUsd,
    totalReserveUsd,
    volume24hUsd,
    impactBps: topPoolLiquidityUsd > 0 ? impactBps : null,
    gates: {
      liquidity: gateLiquidityPass,
      spread: gateSpreadPass,
      security: gateSecurityPass
    },
    eligibleForCap,
    approved: gateLiquidityPass && gateSpreadPass && gateSecurityPass,
    failures
  };
}

export function computeCanonicalProofHash({
  asOfTs,
  mandateId,
  amountUsd,
  source,
  endpoint,
  allocations,
  rejections
}) {
  const canonicalPayload = {
    asOfTs,
    mandate: mandateId,
    amountUsd,
    source,
    endpoint,
    allocations: allocations.map((a) => ({
      symbol: a.symbol,
      mint: a.mint,
      weightBps: a.weightBps,
      allocationUsd: a.allocationUsd,
      dexPriceUsd: a.dexPriceUsd,
      spreadBps: a.spreadBps
    })),
    rejections: rejections.map((r) => ({ pillarId: r.pillarId, reasons: r.reasons }))
  };
  return crypto.createHash('sha256').update(JSON.stringify(canonicalPayload)).digest('hex');
}

export async function evaluateSoV({ amountUsd, mandate = 'balanced', snapshotOverride = null }) {
  const rawAmount = Number(amountUsd);
  if (!Number.isFinite(rawAmount) || rawAmount < 10 || rawAmount > 10_000_000) {
    throw validationError('amountUsd must be between $10 and $10,000,000');
  }
  const totalCents = Math.round(rawAmount * 100);
  const parsedAmount = totalCents / 100;
  const mandateSpec = MANDATES[mandate];
  if (!mandateSpec) {
    throw validationError(`Invalid mandate: ${mandate}`);
  }

  const allCandidates = PILLARS.flatMap((p) => p.candidates);
  const mints = allCandidates.map((c) => c.mint);
  const refIds = [...new Set(allCandidates.flatMap((c) => [c.refId, c.cgId]))];
  const nyseAnchorIds = [...new Set(allCandidates.filter((c) => c.nyseBacked).map((c) => c.cgId))];

  const snapshot =
    snapshotOverride && typeof snapshotOverride === 'object'
      ? snapshotOverride
      : await fetchMarketSnapshot(mints, refIds, { nyseAnchorIds });

  const evaluationsByPillar = {};
  const winnersByPillar = {};
  const rejectedPillars = [];

  for (const pillar of PILLARS) {
    const baseBps = mandateSpec.weightsBps[pillar.id] || 0;
    const initialTargetUsd = (parsedAmount * baseBps) / 10_000;
    const evals = pillar.candidates.map((c) => evaluateCandidate(c, pillar, initialTargetUsd, snapshot));
    evaluationsByPillar[pillar.id] = evals;

    if (baseBps === 0) continue;

    const eligible = evals
      .filter((e) => e.eligibleForCap)
      .sort((a, b) => b.topPoolLiquidityUsd - a.topPoolLiquidityUsd || Math.abs(a.spreadBps) - Math.abs(b.spreadBps));

    if (eligible.length > 0) {
      winnersByPillar[pillar.id] = eligible[0];
    } else {
      rejectedPillars.push({
        pillarId: pillar.id,
        pillarLabel: pillar.label,
        pillarColor: pillar.color,
        originalWeightBps: baseBps,
        reasons: evals.map((e) => `${e.symbol}: ${e.failures.join('; ')}`)
      });
    }
  }

  const allocCentsByPillar = {};
  const capCentsByPillar = {};
  const cappedPillars = new Set();

  let uncapped = Object.keys(winnersByPillar).filter(
    (pid) => winnersByPillar[pid].maxSafeAllocCents > 0
  );
  for (const pid of Object.keys(winnersByPillar)) {
    allocCentsByPillar[pid] = 0;
    capCentsByPillar[pid] = winnersByPillar[pid].maxSafeAllocCents;
  }

  let remainingCents = totalCents;
  for (let pass = 0; pass < PILLARS.length && remainingCents > 0 && uncapped.length > 0; pass++) {
    const weightSum = uncapped.reduce((s, pid) => s + (mandateSpec.weightsBps[pid] || 0), 0);
    if (weightSum <= 0) break;

    const desiredByPid = {};
    const overCapPids = [];

    for (const pid of uncapped) {
      const desired = Math.floor((remainingCents * mandateSpec.weightsBps[pid]) / weightSum);
      desiredByPid[pid] = desired;
      if (desired >= capCentsByPillar[pid]) {
        overCapPids.push(pid);
      }
    }

    if (overCapPids.length > 0) {
      for (const pid of overCapPids) {
        allocCentsByPillar[pid] = capCentsByPillar[pid];
        remainingCents -= capCentsByPillar[pid];
        cappedPillars.add(pid);
      }
      uncapped = uncapped.filter((pid) => !cappedPillars.has(pid));
    } else {
      let used = 0;
      const remainders = [];
      for (const pid of uncapped) {
        allocCentsByPillar[pid] = desiredByPid[pid];
        used += desiredByPid[pid];
        const exact = (remainingCents * mandateSpec.weightsBps[pid]) / weightSum;
        remainders.push({ pid, frac: exact - desiredByPid[pid] });
      }
      remainders.sort((a, b) => b.frac - a.frac);
      let dust = remainingCents - used;
      for (const { pid } of remainders) {
        if (dust <= 0) break;
        if (capCentsByPillar[pid] - allocCentsByPillar[pid] >= 1) {
          allocCentsByPillar[pid] += 1;
          dust -= 1;
        }
      }
      remainingCents = dust;
      break;
    }
  }

  for (const pid of cappedPillars) {
    const w = winnersByPillar[pid];
    rejectedPillars.push({
      pillarId: pid,
      pillarLabel: w.pillarLabel,
      pillarColor: w.pillarColor,
      originalWeightBps: mandateSpec.weightsBps[pid],
      reasons: [
        `${w.symbol}: Capped at 2.00% of ${w.topPoolName} (${fmtExactUsd(capCentsByPillar[pid] / 100)}) — excess routed to remaining headroom / USDC`
      ]
    });
  }

  const rawLegs = [];
  for (const pillar of PILLARS) {
    const cents = allocCentsByPillar[pillar.id] || 0;
    if (cents <= 0) continue;
    const w = winnersByPillar[pillar.id];
    const allocUsd = cents / 100;
    const estFeeAndSlipCents = Math.round((cents * 75) / 10_000);
    const minNetAllocUsd = (cents - estFeeAndSlipCents) / 100;
    const actualImpactBps = w.topPoolLiquidityUsd > 0
      ? Math.round((allocUsd / w.topPoolLiquidityUsd) * 10_000)
      : 0;
    rawLegs.push({
      pillarId: pillar.id,
      pillarLabel: pillar.label,
      pillarColor: pillar.color,
      symbol: w.symbol,
      name: w.name,
      issuer: w.issuer,
      mint: w.mint,
      imageUrl: w.imageUrl,
      decimals: w.decimals,
      baseWeightBps: mandateSpec.weightsBps[pillar.id],
      capped: cappedPillars.has(pillar.id),
      cents,
      allocationUsd: allocUsd,
      estFeeAndSlipUsd: estFeeAndSlipCents / 100,
      minNetAllocUsd,
      dexPriceUsd: w.dexPriceUsd,
      refPriceUsd: w.refPriceUsd,
      refAnchorType: w.refAnchorType,
      change24hPct: w.change24hPct,
      spreadBps: w.spreadBps,
      topPoolName: w.topPoolName,
      topPoolAddress: w.topPoolAddress,
      topPoolLiquidityUsd: w.topPoolLiquidityUsd,
      impactBps: actualImpactBps
    });
  }

  if (remainingCents > 0) {
    rawLegs.push({
      pillarId: 'usdc_fallback',
      pillarLabel: 'USDC Liquidity Overflow Reserve',
      pillarColor: '#2775CA',
      symbol: 'USDC',
      name: 'USD Coin (2% Pool Cap Overflow)',
      issuer: 'Circle',
      mint: USDC_MINT,
      imageUrl: USDC_ICON,
      decimals: 6,
      baseWeightBps: 0,
      capped: false,
      cents: remainingCents,
      allocationUsd: remainingCents / 100,
      estFeeAndSlipUsd: 0,
      minNetAllocUsd: remainingCents / 100,
      dexPriceUsd: 1,
      refPriceUsd: 1,
      refAnchorType: 'native-usdc',
      change24hPct: 0,
      spreadBps: 0,
      topPoolName: 'USDC Native Reserve',
      topPoolAddress: null,
      topPoolLiquidityUsd: null,
      impactBps: 0
    });
  }

  const bpsFloors = rawLegs.map((leg) => Math.floor((leg.cents * 10_000) / totalCents));
  const bpsFracs = rawLegs
    .map((leg, i) => ({ i, frac: (leg.cents * 10_000) / totalCents - bpsFloors[i] }))
    .sort((a, b) => b.frac - a.frac);
  let bpsRem = 10_000 - bpsFloors.reduce((s, v) => s + v, 0);
  for (const item of bpsFracs) {
    if (bpsRem <= 0) break;
    bpsFloors[item.i] += 1;
    bpsRem -= 1;
  }

  const allocations = rawLegs.map((leg, i) => {
    const weightBps = bpsFloors[i];
    const { cents, ...rest } = leg;
    return {
      ...rest,
      weightBps,
      redistributed: weightBps !== leg.baseWeightBps
    };
  });

  const allEvaluations = PILLARS.flatMap((p) => {
    const finalLegUsd = (allocCentsByPillar[p.id] || 0) / 100;
    const evals = evaluationsByPillar[p.id] || [];
    return evals.map((e) => {
      if (finalLegUsd > 0 && winnersByPillar[p.id]?.mint === e.mint) {
        const finalImpact = e.topPoolLiquidityUsd > 0
          ? Math.round((finalLegUsd / e.topPoolLiquidityUsd) * 10_000)
          : null;
        return {
          ...e,
          impactBps: finalImpact,
          gates: { ...e.gates, liquidity: e.eligibleForCap },
          approved: e.eligibleForCap,
          failures: e.eligibleForCap ? [] : e.failures,
          statusNote: cappedPillars.has(p.id) ? 'CAPPED_AT_2PCT_HEADROOM' : 'ELIGIBLE'
        };
      }
      return e;
    });
  });

  const rejections = rejectedPillars;
  const hasUsdcOverflow = remainingCents > 0;
  const hardMoneyCount = allocations.filter((a) => a.pillarId !== 'usdc_fallback').length;

  const totalTrackedPoolLiquidityUsd = allEvaluations.reduce(
    (sum, c) => sum + (c.topPoolLiquidityUsd || 0),
    0
  );
  const weightedSpreadBps = Math.round(
    allocations.reduce((sum, a) => sum + ((a.spreadBps || 0) * a.weightBps) / 10_000, 0)
  );
  const weightedAbsSpreadBps = Math.round(
    allocations.reduce((sum, a) => sum + (Math.abs(a.spreadBps || 0) * a.weightBps) / 10_000, 0)
  );
  const maxImpactBps = allocations.reduce((max, a) => Math.max(max, a.impactBps || 0), 0);

  const proofHash = computeCanonicalProofHash({
    asOfTs: snapshot.fetchedAt,
    mandateId: mandateSpec.id,
    amountUsd: parsedAmount,
    source: snapshot.source,
    endpoint: snapshot.endpoint,
    allocations,
    rejections
  });

  const status = hardMoneyCount === 0
    ? 'FAIL_CLOSED_USDC'
    : (rejections.length > 0 || hasUsdcOverflow)
      ? 'APPROVED_REDISTRIBUTED'
      : 'APPROVED_FULL';

  let editorialHeadline;
  if (status === 'APPROVED_FULL') {
    editorialHeadline = `${fmtExactUsd(parsedAmount)} approved across all ${hardMoneyCount} Hard-Money pillars (${allocations.map((a) => `${a.symbol} ${(a.weightBps / 100).toFixed(0)}%`).join(' · ')}) with ${(weightedAbsSpreadBps / 100).toFixed(2)}% mean abs spread and ${(maxImpactBps / 100).toFixed(2)}% max Solana pool impact.`;
  } else if (status === 'APPROVED_REDISTRIBUTED') {
    const usdcLeg = allocations.find((a) => a.pillarId === 'usdc_fallback');
    editorialHeadline = usdcLeg
      ? `Solana 2.00% pool caps reached at ${fmtExactUsd(parsedAmount)} — ${fmtExactUsd((totalCents - Math.round(usdcLeg.allocationUsd * 100)) / 100)} deployed across Hard-Money pools and ${fmtExactUsd(usdcLeg.allocationUsd)} (${(usdcLeg.weightBps / 100).toFixed(1)}%) held in USDC Reserve.`
      : `Safety gates / 2.00% pool cap triggered on ${rejections.map((r) => r.pillarLabel).join(', ')} at ${fmtExactUsd(parsedAmount)} — excess deterministically rebalanced across ${allocations.map((a) => `${a.symbol} ${(a.weightBps / 100).toFixed(1)}%`).join(' · ')}.`;
  } else {
    editorialHeadline = `All Hard-Money pillars failed safety gates at ${fmtExactUsd(parsedAmount)} — fail-closed to 100% USDC Reserve.`;
  }

  return {
    status,
    mandate: { id: mandateSpec.id, label: mandateSpec.label },
    amountUsd: parsedAmount,
    asOfTs: snapshot.fetchedAt,
    nyseWeekendRegime: Boolean(snapshot.nyseWeekendRegime),
    editorialHeadline,
    summary: {
      totalTrackedPoolLiquidityUsd,
      weightedSpreadBps,
      weightedAbsSpreadBps,
      maxImpactBps,
      trackedMintsCount: allEvaluations.length
    },
    dataSource: {
      source: snapshot.source,
      endpoint: snapshot.endpoint,
      cached: snapshot.cached,
      cacheAgeSec: snapshot.cacheAgeSec,
      attribution: 'Market & onchain data powered by CoinGecko API'
    },
    gatesConfig: GATES,
    estimatedCostModel: {
      lpFeeBps: 25,
      maxSlippageBps: 50,
      totalExecutionBufferBps: 75
    },
    allocations,
    rejections,
    candidateAudit: allEvaluations,
    mcpTrace: snapshot.trace || [],
    proof: {
      algorithm: 'SHA-256',
      hash: proofHash,
      memoPayload: `SOV1|${mandateSpec.id}|${parsedAmount}|${proofHash.slice(0, 24)}`
    }
  };
}

export async function validateExecutionGuard({ outputMint, amountUsd, snapshotOverride = null }) {
  const cleanMint = String(outputMint || '').trim();
  if (!ALLOWED_OUTPUT_MINTS.has(cleanMint)) {
    const err = new Error('outputMint not in SoV allowlist');
    err.statusCode = 403;
    throw err;
  }
  const parsedUsd = Number(amountUsd);
  if (!Number.isFinite(parsedUsd) || parsedUsd < 1 || parsedUsd > 10_000_000) {
    throw validationError('amountUsd must be between $1 and $10,000,000');
  }

  const verdict = await evaluateSoV({
    amountUsd: Math.max(10, parsedUsd),
    mandate: 'balanced',
    snapshotOverride
  });
  const candidate = verdict.candidateAudit.find((c) => c.mint === cleanMint);
  if (!candidate || !candidate.eligibleForCap) {
    const reasons = candidate?.failures?.join('; ') || 'failed live safety gates';
    const err = new Error(`FAIL_CLOSED_GATE: ${candidate?.symbol || cleanMint} blocked (${reasons})`);
    err.statusCode = 403;
    throw err;
  }

  const requestedCents = Math.round(parsedUsd * 100);
  if (requestedCents > candidate.maxSafeAllocCents) {
    const err = new Error(
      `FAIL_CLOSED_CAP: ${fmtExactUsd(parsedUsd)} exceeds 2.00% pool impact ceiling (${fmtExactUsd(candidate.maxSafeAllocUsd)}) on ${candidate.topPoolName}`
    );
    err.statusCode = 403;
    throw err;
  }

  return candidate;
}
