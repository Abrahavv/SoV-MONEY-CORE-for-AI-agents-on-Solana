---
name: sov-money-core
description: Deterministic Hard-Money (Store of Value) oracle and execution guardrail for AI agents allocating treasury capital on Solana across Bitcoin, Tokenized Gold, US Treasuries, and Blue-Chip Equities using the official CoinGecko MCP Server. Enforces 3 fail-closed safety gates (liquidity depth, dual-anchor anti-weekend spread, and onchain verification) plus server-guarded Jupiter VersionedTransaction assembly.
---

# SoV-Money Core — Hard-Money Oracle Skill

## Mandatory Rules
1. **Grounded Data Only:** Do not estimate or recall prices, pool liquidity, or spreads from model memory. Query live data exclusively through the official **CoinGecko MCP Server** (`https://mcp.pro-api.coingecko.com/mcp` or `https://mcp.api.coingecko.com/mcp`).
2. **Fail-Closed Discipline:** If any required price or pool metric is missing, reject that asset. If all pillars fail, emit `100% USDC Hold` (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`).
3. **Attribution:** Every response MUST include: *"Market & onchain data powered by CoinGecko API"*.

## 0. Fast Path: Connect Directly to SoV-Money Core MCP Server
If you have access to a deployed or local **SoV-Money Core** instance (`<ORIGIN>/api/mcp`), connect to its deterministic MCP server to execute all integer basis-point math in Node with server-enforced `HTTP 403` guardrails:
```bash
claude mcp add --transport http sov-money-core <ORIGIN>/api/mcp
```
Available deterministic MCP tools on `/api/mcp`:
- `evaluate_hard_money_allocation({ amountUsd, mandate })`
- `audit_solana_sov_candidates({ amountUsd })`
- `quote_solana_execution({ outputMint, amountUsd, slippageBps })` — enforces live 3-gate eligibility and `<= 2.00%` primary pool impact server-side, returning normalized `priceImpactPct` (percent) and `priceImpactBps` (bps).
- `build_solana_swap_transaction({ outputMint, amountUsd, userPublicKey, slippageBps })` — enforces all 3 gates + `<= 2.00%` cap server-side and returns an unsigned base64 Solana Mainnet `VersionedTransaction` via Jupiter Swap API.

If `/api/mcp` is not connected, execute the standalone procedure below directly over the official **CoinGecko MCP Server** (`https://mcp.api.coingecko.com/mcp`).

## 1. Verified Solana Hard-Money Pillars

| Pillar | Candidate 1 (SPL Mint) | Candidate 2 (SPL Mint) | Reference CoinGecko IDs |
| :--- | :--- | :--- | :--- |
| **Bitcoin (`btc`)** | `cbBTC` (`cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij`) | `WBTC` (`3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh`) | `bitcoin` (24/7 global spot) |
| **Tokenized Gold (`gold`)** | `XAUt0` (`AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P`) | `GLDx` (`Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re`) | `tether-gold` (24/7 spot), `gold-xstock` (+ NYSE Fri close) |
| **US Treasuries (`treasury`)** | `USDY` (`A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6`) | `SGOVx` (`XsYD72ntjj7ZwoFDZCDmN2gamTcLpnywqvG7PQN5vCN`) | `ondo-us-dollar-yield`, `ishares-0-3-month-treasury-bond-etf-xstock` |
| **Blue-Chip Equities (`equities`)** | `SPYx` (`XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W`) | `NVDAx` (`Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh`) | `sp500-xstock`, `nvidia-xstock` (+ NYSE Fri close) |

## 2. Treasury Mandates (Integer bps, sum = 10000)
- `preservation`: `btc=1500` (15%), `gold=3500` (35%), `treasury=4000` (40%), `equities=1000` (10%)
- `balanced`: `btc=3000` (30%), `gold=2500` (25%), `treasury=2500` (25%), `equities=2000` (20%)
- `hard_money`: `btc=5500` (55%), `gold=3500` (35%), `treasury=1000` (10%), `equities=0` (0%)

## 3. Execution Procedure (Single-Pass DAG)
1. **Fetch Live Data via CoinGecko MCP:**
   - Spot reference prices (`simple.price.get`) for all reference IDs in `usd`.
   - Solana onchain token prices, 24h volumes, total reserves, CoinGecko listing IDs (`coingecko_coin_id`), and primary pool liquidity (`onchain.networks.tokens.multi.getAddresses` with `network: 'solana', include: 'top_pools'`), preferring direct `USDC`/`USDT` pools `>= $250,000` and inverting 24h pool change whenever the audited token is `quote_token`.
   - During NYSE weekend closure (`Fri >= 21:00 UTC` through `Mon < 14:30 UTC`), fetch 4-day hourly `coins.marketChart.get(id, { vs_currency: 'usd', days: '4' })` for NYSE-backed xStocks (`GLDx`, `SGOVx`, `SPYx`, `NVDAx`) to extract the last Friday `<= 21:00 UTC` NYSE session close.
2. **Apply 3 Deterministic Safety Gates per Candidate:**
   - **Gate 1 — Liquidity Depth:** `topPoolReserveUsd >= 250000` AND `allocationUsd <= topPoolReserveUsd * 0.02` (≤ 2.00% pool impact).
   - **Gate 2 — Dual-Anchor Spread:** `abs((dexPriceUsd - spotRefUsd) / spotRefUsd) <= 0.015` AND (during NYSE weekend closure for NYSE-backed assets) `abs((dexPriceUsd - nyseFridayCloseUsd) / nyseFridayCloseUsd) <= 0.015` (≤ ±1.50%).
   - **Gate 3 — Onchain Verification & Reserve Integrity:** verified `coingecko_coin_id`, `volume24hUsd > 0`, verified `topPool`, and `totalReserveUsd >= 250000`.
3. **Select & Water-Fill Capped Allocation:**
   - Pick the highest-liquidity eligible candidate per pillar (tie-breaking by tightest absolute spread).
   - Allocate capital proportionally using **Water-Filling capped at `2.00%` of each pillar's primary Solana pool** (`capUsd = topPoolReserveUsd * 0.02`): any excess above a pillar's `2.00%` cap flows proportionally into remaining uncapped Hard-Money pillars.
   - If total capital exceeds the combined `2.00%` headroom of all eligible Hard-Money pools, route ONLY the remaining overflow to `USDC Liquidity Overflow Reserve` (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`) — or `100% USDC Hold` if zero pillars are eligible.
   - Normalize final weights in integer basis points summing to exactly `10000 bps` and exact USD cents.
4. **Emit Verifiable Output:**
   - Return structured JSON with `allocations`, `rejections`, cited CoinGecko prices/liquidity, a canonical `SHA-256` digest of the verdict payload, and a Solana Memo string (`SOV1|<mandate>|<amountUsd>|<sha256_prefix>`).
