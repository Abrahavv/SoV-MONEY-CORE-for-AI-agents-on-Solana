# SoV-Money Core Agents

**Deterministic Hard-Money (Store of Value) MCP Agent, 3-Gate risk filter, and portable Agent Skill for Solana treasury preservation across Bitcoin, Tokenized Gold, US Treasuries, and Blue-Chip Equities — grounded in live CoinGecko MCP data with server-enforced `HTTP 403` execution guards, executable Jupiter Mainnet `VersionedTransaction` assembly, and Solana Memo attestation.**

| | |
| --- | --- |
| **Live App** | https://sovforagentss.vercel.app |
| **Live MCP Server** | `https://sovforagentss.vercel.app/api/mcp` (`4` deterministic tools) |
| **Track** | Long Tail: AI Agents with CoinGecko Data (1 Project, 1 Track) |
| **Build Provenance** | **New Build (Dec 6–14, 2026)** built from scratch for CoinGecko × Superteam Long Tail |
| **Built by** | **TargetsFi** (`targetsfi`) |
| **Coverage** | **4 Hard-Money Pillars** · **8 Solana Mainnet Mints** (`cbBTC`, `WBTC`, `XAUt0`, `GLDx`, `USDY`, `SGOVx`, `SPYx`, `NVDAx`) |
| **AI Runtime** | **Autonomous CLI Agent (`agent/treasury-agent.mjs`)** + **Live `/api/mcp` Server** + **`skill/SKILL.md`** over **Official CoinGecko MCP** (`mcp.pro-api.coingecko.com/mcp` / `mcp.api.coingecko.com/mcp`) |
| **Architecture** | **Zero-Build** (`0 npm install`, pure Node 18+ ESM + Vanilla HTML/CSS/SVG + Vercel Functions) |
| **Solana Layer** | **Executable Jupiter Mainnet `VersionedTransaction` Builder & Wallet Signing** (`POST /api/jupiter-swap`) + **Devnet Memo Proof** (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) |
| **Data Attribution** | **Market & onchain data powered by [CoinGecko API](https://www.coingecko.com/en/api)** |
| **License** | Apache-2.0 |

> ### `0 npm install · 4-Tool MCP Server · Dual-Anchor NYSE Close Spread Gate · Server-Enforced 403 Guards · Executable Jupiter VersionedTransaction · 16/16 Automated Checks`
>
> Autonomous trading bots and DAO treasury scripts on Solana can execute swaps, **but often lack liquidity-sizing rules and off-hours RWA price anchors.** Swapping `$10,000–$100,000` into tokenized Gold, US Treasuries, or Equities on Solana during a weekend or into a shallow DEX pool can lose **1.5%–4.0%** to pool price impact or off-hours markups.
>
> **SoV-Money Core Agents** places a deterministic pre-trade risk filter between AI agents and Solana DEX execution. Every request queries the **official CoinGecko MCP Server** via Streamable HTTP JSON-RPC (`initialize` → `tools/call: execute`), evaluates 8 Solana SPL / Token-2022 mints across **3 Fail-Closed Safety Gates** (Liquidity Depth, Dual-Anchor Venue & Friday NYSE-Close Spread, and Onchain Verification & Reserve Integrity), rebalances capital via **2.00% pool-cap Water-Filling (`10,000 bps`)**, blocks non-compliant quotes or swap transactions with **`HTTP 403`**, assembles unsigned Mainnet **`VersionedTransaction`** payloads via Jupiter Swap API, and records a **SHA-256 Proof of Grounded Decision** on the **Solana Memo Program**.

---

## Live Application Screenshots & Real-Time Verdict Card

### 1. Oracle Console & `$100K` Stepped Capacity Regime Curve
![SoV-Money Core Oracle Console and Stepped Capacity Curve](docs/screenshots/01-oracle-console.png)

### 2. Gate 1 Pool Depth, Gate 2 Spread Radar & Approved Basket
![Gate 1 Liquidity Depth, Gate 2 Spread Radar, and Approved Execution Basket](docs/screenshots/02-gates-and-execution.png)

### 3. Complete 8-Asset Safety Audit Matrix, Agent MCP Studio & Live JSON-RPC Trace
![8-Asset Safety Gate Audit Matrix and Live CoinGecko MCP JSON-RPC Trace](docs/screenshots/03-audit-and-mcp-trace.png)

### 4. Live Server-Rendered Production Verdict Card (`/api/card.svg`)
![SoV-Money Core $100,000 Water-Filling Redistribution Live Verdict](https://sovforagentss.vercel.app/api/card.svg?amountUsd=100000&mandate=balanced)

---

## For Judges & Audit Agents: Verify in 60 Seconds (`0 npm install`)

```bash
# 1. Configure environment (optional Analyst/Pro key stays strictly server-side; works without keys too)
cp .env.example .env

# 2. Run the 16/16 verification suite (offline NYSE-close & fail-closed tests + quote_token math + live MCP + 403 tx guards)
npm test

# 3. Run the Autonomous MCP Treasury Agent end-to-end ($100,000 Balanced SoV -> independent SHA-256 -> VersionedTransaction build)
npm run agent

# 4. Launch the zero-build web console & MCP server on http://localhost:3000
npm start
```

### Sample Autonomous Agent Execution (`npm run agent`)

```text
=== SoV-Money Core · Autonomous MCP Treasury Agent ===
MCP Transport : http://localhost:3664/api/mcp (Protocol 2025-03-26)
Market Feed   : coingecko-mcp (https://mcp.api.coingecko.com/mcp)
Capital / Mode: $100,000 · Balanced SoV
Verdict Status: APPROVED_REDISTRIBUTED
Proof SHA-256 : e0da3d0239be12ac00e19ace90cf52ddb35e1399cc5e86fae057244e92860321 [VERIFIED INDEPENDENTLY]
Solana Memo   : SOV1|balanced|100000|e0da3d0239be12ac00e19ace

Execution Plan:
  • [ 35.06% |   $35,055.37] cbBTC  VERSIONED_TX_BUILT (501B) -> 0.73378 cbBTC via BisonFi -> Scorch -> Whirlpool (impact 0.071%)
  • [ 12.36% |   $12,361.57] GLDx   READY_FOR_SIGNING -> 36.21706 GLDx via Whirlpool -> Raydium CLMM -> BisonFi -> Whirlpool (impact 0.089%)
  • [ 29.21% |   $29,212.81] USDY   READY_FOR_SIGNING -> 25,248.38106 USDY via Whirlpool (impact 0.009%)
  • [ 23.37% |   $23,370.25] NVDAx  READY_FOR_SIGNING -> 182.14292 NVDAx via GoonFi V2 -> Raydium CLMM -> BisonFi -> Meteora DLMM (impact 0.160%)

Attribution   : Market & onchain data powered by CoinGecko API
```

### Connect Any External AI Agent in 1 Command (4 Channels)

```bash
# Channel 1 (Built-in Autonomous CLI Agent): Zero-dependency Node 18+ MCP agent (--json & --vault supported)
node agent/treasury-agent.mjs --amount 100000 --mandate balanced

# Channel 2 (Remote MCP Server): Connect Claude Code / Cursor / Windsurf directly to our 4-tool MCP Server
claude mcp add --transport http sov-money-core https://sovforagentss.vercel.app/api/mcp
# Tools: evaluate_hard_money_allocation, audit_solana_sov_candidates, quote_solana_execution, build_solana_swap_transaction

# Channel 3 (Stateless Bot REST API): Direct JSON endpoints (/api/run, /api/jupiter-quote, /api/jupiter-swap)
curl -sX POST https://sovforagentss.vercel.app/api/run -H "Content-Type: application/json" -d '{"amountUsd":5000,"mandate":"balanced"}'

# Channel 4 (Portable SKILL.md): Standalone skill directly over Official CoinGecko MCP Server
claude mcp add --transport http coingecko https://mcp.api.coingecko.com/mcp
```

### Technical Comparison (Unfiltered Swap Bots vs. SoV-Money Core Agents)

| Dimension | Unfiltered Crypto Swap Bots | SoV-Money Core Agents |
| :--- | :--- | :--- |
| **Price & Pool Grounding** | Unverified prompts or ad-hoc REST calls | **Official CoinGecko Pro/Public MCP** (`/mcp` Streamable HTTP) + auditable JSON-RPC latency trace |
| **RWA Weekend & Pool Traps** | Swaps into shallow pools or off-hours RWA premiums | **Dual-Anchor Spread Gate**: global spot/VWAP + **Friday `21:00 UTC` NYSE Close** (`coins.marketChart`) on weekends |
| **Execution Enforcement** | UI-only warnings | **Server-side `HTTP 403`** on `/api/jupiter-quote`, `/api/jupiter-swap` & MCP tools when gates fail or size > 2% pool cap |
| **Solana Execution Depth** | Deep-links only | **Executable Mainnet `VersionedTransaction` builder** (`POST /api/jupiter-swap` + Wallet Standard signing) + **Devnet Memo** |
| **Capital Math & Precision** | Float drift or unnormalized quote impact ratios | **Exact `10,000 bps` Hamilton Water-Filling**, cent-exact USD (`$0.00` drift), `BigInt` `u64` amounts & `quote_token` inversion |

---

## 1. What It Is

**In one sentence:** A deterministic Hard-Money risk engine, 4-tool MCP server, and autonomous CLI agent that sizes Solana treasury allocations against live CoinGecko pool liquidity and reference price anchors before building executable Jupiter swap transactions.

### Core Capabilities

1. **4 Hard-Money Pillars (8 Solana Mainnet Mints):** Evaluates two institutional candidates per pillar (`cbBTC` vs. `WBTC`, `XAUt0` vs. `GLDx`, `USDY` vs. `SGOVx`, `SPYx` vs. `NVDAx`), prefers direct `USDC`/`USDT` pools `≥ $250K` over cross-asset peg pools, inverts `quote_token` 24h ratios accurately, and selects the deepest eligible pool. *(Note on `SGOVx`: `XsYD72ntjj7ZwoFDZCDmN2gamTcLpnywqvG7PQN5vCN` is a live SPL-Token-2022 Backed Finance mint on Solana Mainnet with `~140K` shares minted off-DEX but `$0` active Solana DEX liquidity — kept intentionally in the 8-mint catalog as a live fail-closed proof alongside `USDY`'s `$2.92M` pool).*
2. **Autonomous MCP Agent (`agent/treasury-agent.mjs`):** Connects to `/api/mcp` via JSON-RPC 2.0, audits all 8 candidates, computes the `10,000 bps` Water-Filling basket, **independently recomputes the canonical `SHA-256` digest**, verifies `403` guardrail blocking on ineligible mints, quotes Jupiter routes, and verifies serialized Mainnet `VersionedTransaction` assembly.
3. **Stepped Capacity & Safety-Gate Regime Curve (`$100 → $300K`) + Pure SVG Radars:** Interactive 54-bin stepped stacked chart (`Capacity | Hard-Money Cap` toggle) with shareable URL state (`?amount=100000&mandate=balanced&chart=real`), paired with a **Solana Pool Depth Bar Chart** (`$250K` floor) and a **Center-Zero Spread Radar** (`±1.50%` band) in pure SVG (`0 KB` chart libraries).
4. **Executable Solana Mainnet Swaps + Devnet Memo Attestation:** Multi-wallet **Solana Wallet Standard** selector (`Phantom`, `Solflare`, `Backpack`, `Brave Wallet`) supporting both **direct Mainnet `VersionedTransaction` swap signing** (`Sign Swap Tx` via `/api/jupiter-swap`) and **Devnet Memo attestation** (`SOV1|<mandate>|<usd>|<sha256_prefix>`).
5. **Proof Card Studio (`/api/card.svg` + 1-Click PNG Copy):** Server-rendered `1200×630` SVG Verdict Cards with strict CSP, clickable CoinGecko attribution, pillar colors, and SHA-256 digest.

---

## 2. Deterministic 3-Gate Pipeline & Treasury Mandates

```mermaid
flowchart LR
    A["Input: amountUsd + mandate"] --> B["CoinGecko Pro/Public MCP (/mcp JSON-RPC)"]
    B --> G1["Gate 1: Pool >= $250K & Impact <= 2.00%"]
    G1 --> G2["Gate 2: |DEX - Spot/NYSE Fri Close| <= 1.50%"]
    G2 --> G3["Gate 3: Verified cgId, 24h Vol > $0 & Reserve >= $250K"]
    G3 --> R["Water-Filling Redistribution (10,000 bps) or 100% USDC Hold"]
    R --> E["Server 403 Guard + Jupiter VersionedTransaction + Solana Memo"]
```

### Gate 2 Reference Methodology (Spot vs. Weekend NYSE Close Anchor)
- **24/7 Global Spot Assets (`cbBTC`, `WBTC`, `XAUt0`):** Solana DEX price is compared against CoinGecko's global multi-exchange spot price (`bitcoin`, `tether-gold`).
- **24/7 Yield Bearers (`USDY`):** Solana DEX price is compared against CoinGecko's global `ondo-us-dollar-yield` reference price.
- **NYSE-Backed xStocks (`GLDx`, `SGOVx`, `SPYx`, `NVDAx`):** Checked against **two** anchors:
  1. **Cross-Venue VWAP (`simple.price`):** Catches local Solana DEX pool dislocations against global CEX+DEX venues (Kraken, Bybit, Gate, Solana).
  2. **Friday `21:00 UTC` NYSE Closing Bell Anchor (`coins.marketChart`, active Fri `≥ 21:00 UTC` → Mon `< 14:30 UTC`):** Extracts the last weekday `≤ 21:00 UTC` price from CoinGecko's 4-day hourly chart and enforces `|DEX - FridayNYSEClose| ≤ 1.50%`, blocking trades even when CEXes and Solana DEXes drift upward together over the weekend.

### Treasury Mandates (Integer Basis Points, Exact Sum = `10,000 bps`)

| Mandate | ID | Bitcoin (`#F7931A`) | Tokenized Gold (`#F5E727`) | US Treasuries (`#38BDF8`) | Blue-Chip Equities (`#14F195`) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Pure Preservation** | `preservation` | `1500` (15%) | `3500` (35%) | `4000` (40%) | `1000` (10%) |
| **Balanced SoV** | `balanced` | `3000` (30%) | `2500` (25%) | `2500` (25%) | `2000` (20%) |
| **Hard-Money BTC/Gold** | `hard_money` | `5500` (55%) | `3500` (35%) | `1000` (10%) | `0` (0%) |

---

## 3. Portable Agent Skill (`skill/SKILL.md`)

[`skill/SKILL.md`](skill/SKILL.md) packages the 4 pillars, 8 verified SPL mints, 3 mandates, `quote_token` normalization rules, dual-anchor NYSE weekend spread equations, and `/api/mcp` tool schemas so any MCP-capable coding or treasury agent (**Claude Code**, **Cursor**, **Windsurf**, **Codex**) can apply the same deterministic checks.

---

## 4. How CoinGecko API & MCP Server are Used

- **3-Tier Official CoinGecko MCP & Pro Fallback (`lib/mcpClient.mjs`):**
  1. **Official CoinGecko Pro MCP (`https://mcp.pro-api.coingecko.com/mcp`)** with server-only `x-cg-pro-api-key` when `COINGECKO_API_KEY` is configured.
  2. **Official CoinGecko Public MCP (`https://mcp.api.coingecko.com/mcp`)** zero-key Streamable HTTP JSON-RPC 2.0 (`initialize` → `tools/call: execute`).
  3. **CoinGecko Pro REST Fallback (`https://pro-api.coingecko.com/api/v3`)** if MCP rate-limits under heavy concurrency.
- **Grounded Endpoints & Normalization:**
  - `client.simple.price.get({ vs_currencies: 'usd', include_24hr_change: true, ids: ... })` for live spot & global VWAP reference prices.
  - `client.onchain.networks.tokens.multi.getAddresses(mints, { network: 'solana', include: 'top_pools' })` for Solana SPL DEX prices, verified `coingecko_coin_id` mappings, token icons (`image_url`), 24h volumes, total reserves, and `top_pools` (`8` mints per batch, within the `30`-address limit).
  - `client.coins.marketChart.get(id, { vs_currency: 'usd', days: '4' })` during NYSE weekend closures to anchor NYSE-backed xStocks to Friday's `≤ 21:00 UTC` session close.
  - `normalizeOnchainTokens` prefers direct `USDC`/`USDT` pools `≥ $250K` over cross-asset peg pools (`cbBTC / WBTC`, `XAUt0 / GLDx`) and inverts `price_change_percentage.h24` whenever the audited token is `quote_token` in a USD pair.
- **Bounded LRU Cache (`32` entries, `60s` TTL), Singleflight Coalescing & Exponential `Retry-After` Backoff:** Concurrent requests share one in-flight promise, preventing memory growth and rate-limit stampedes, with serverless-safe 4.5s per-request timeouts and EST/EDT + NYSE holiday awareness.

---

## 5. How Solana is Used

- **8 Solana Mainnet Hard-Money SPL / Token-2022 Mints:**
  - **Bitcoin:** `cbBTC` ([`cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij`](https://solscan.io/token/cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij)) · `WBTC` ([`3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh`](https://solscan.io/token/3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh))
  - **Tokenized Gold:** `XAUt0` ([`AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P`](https://solscan.io/token/AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P)) · `GLDx` ([`Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re`](https://solscan.io/token/Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re))
  - **US Treasuries:** `USDY` ([`A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6`](https://solscan.io/token/A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6)) · `SGOVx` ([`XsYD72ntjj7ZwoFDZCDmN2gamTcLpnywqvG7PQN5vCN`](https://solscan.io/token/XsYD72ntjj7ZwoFDZCDmN2gamTcLpnywqvG7PQN5vCN))
  - **Blue-Chip Equities:** `SPYx` ([`XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W`](https://solscan.io/token/XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W)) · `NVDAx` ([`Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh`](https://solscan.io/token/Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh))
- **Executable Mainnet Jupiter `VersionedTransaction` Assembly & Signing (`/api/jupiter-swap` & `build_solana_swap_transaction`):** Validates all 3 safety gates and `≤ 2.00%` primary pool impact server-side (`HTTP 403` on violation), enforces `≤ 200 bps` quoted route impact, builds a serialized Mainnet `VersionedTransaction` via Jupiter Swap API, and signs/broadcasts directly through **Solana Wallet Standard** (`Sign Swap Tx` in the UI) or returns the base64 transaction to autonomous MCP agents.
- **Proof of Grounded Decision (Solana Memo Program):** Signs `SOV1|<mandate>|<amountUsd>|<sha256_prefix>` and broadcasts to `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` on Solana Devnet with a Solscan verification link.

---

## 6. Built vs. Roadmap

`●` = built & tested · `—` = not claimed.

| Capability | Built & Tested | Roadmap | Status Today |
| :--- | :---: | :---: | :--- |
| **Autonomous MCP Treasury Agent (`agent/treasury-agent.mjs`) + 4-Tool `/api/mcp`** | ● | — | ✅ Live 4-tool MCP server + CLI agent with independent SHA-256 & `VersionedTransaction` verification |
| **CoinGecko Pro/Public MCP + `quote_token` + Friday NYSE-Close Anchor** | ● | — | ✅ Live JSON-RPC trace, singleflight cache, USDC pool preference & `coins.marketChart` weekend anchor |
| **4 Pillars / 8 Solana Mints + Water-Filling 3 Gates + Server `403` Guardrails** | ● | — | ✅ Exact `10,000 bps`, cent-exact USD (`$0.00` drift), `75 bps` cost buffer & `403` execution enforcement |
| **Executable Mainnet Jupiter `VersionedTransaction` Signing + Devnet Memo** | ● | — | ✅ `POST /api/jupiter-swap` + Wallet Standard Mainnet swap signing & Devnet Memo proof |
| **Pure SVG Console, Shareable URLs, `/api/card.svg` & `skill/SKILL.md`** | ● | — | ✅ Pure SVG (`0 KB` chart libraries), `BigInt` `u64` formatting, strict CSP SVG card & portable Skill |
| **Automated Multi-Sig Squads v4 Proposal Creation** | — | ● | Planned post-hackathon for multi-sig DAO vaults |

---

## 7. Stack & Repository Layout

```text
SoV-Money Core Agents/
├── package.json             # Zero-dependency Node >=18 ESM manifest (npm start / test / agent)
├── LICENSE                  # Apache-2.0 License
├── server.mjs               # Zero-dependency Node 18+ static server + API router + CSP & security headers
├── vercel.json              # Vercel rewrites (/api/card.svg, /skill/SKILL.md) + security headers
├── .env.example             # Server-only COINGECKO_API_KEY template (0 client exposure)
├── agent/
│   └── treasury-agent.mjs   # Autonomous MCP client agent (4-stage DAG + SHA-256 + tx builder check)
├── skill/
│   └── SKILL.md             # Portable Agent Skill for Claude Code / Cursor / Windsurf / Codex
├── api/
│   ├── mcp.js               # POST/GET /api/mcp -> Streamable HTTP MCP Server (4 tools, <=10 batch guard)
│   ├── run.js               # POST/GET/HEAD /api/run -> deterministic oracle JSON verdict
│   ├── jupiter-quote.js     # GET/HEAD /api/jupiter-quote -> 3-Gate & 2% cap enforced Jupiter quotes
│   ├── jupiter-swap.js      # POST /api/jupiter-swap -> 3-Gate enforced Mainnet VersionedTransaction builder
│   └── card.svg.js          # GET/HEAD /api/card.svg -> strict-CSP 1200x630 SVG Verdict Card
├── lib/
│   ├── mcpClient.mjs        # Pro/Public CoinGecko MCP client, NYSE Friday close anchor & quote_token math
│   ├── sovOracle.mjs        # 4 Hard-Money pillars, dual-anchor 3 gates, Water-Filling & 403 guard
│   ├── jupiter.mjs          # Normalized Jupiter Quote + VersionedTransaction Swap API client
│   └── card.mjs             # Pure SVG 1200x630 Verdict Card renderer with clickable attribution
├── tests/
│   └── verify.mjs           # 16/16 automated offline + live E2E verification & anti-leak suite
├── docs/
│   └── screenshots/         # Real 1440px UI screenshots (console, radars, audit matrix & MCP trace)
└── public/
    ├── index.html           # Web console + Open Graph tags + Wallet & Proof Card modals
    ├── style.css            # Obsidian dark tokens (#07080a) + responsive mobile grid
    ├── app.js               # Pure SVG charts, URL state sync, BigInt u64 math, confirmed Mainnet swap & Memo signing
    ├── SKILL.md             # Static mirror of skill/SKILL.md (byte-for-byte parity enforced by tests)
    └── *.svg / *.png        # CoinGecko, Solana, X & TargetsFi static brand assets
```

---

## 8. Local Setup & Live Embed Example

```bash
cp .env.example .env
npm test
npm run agent
npm start
```

### Live Newsletter / Substack / GitHub Verdict Card Embed

```html
<!-- Balanced $5,000 Verdict Card -->
<img src="https://sovforagentss.vercel.app/api/card.svg?amountUsd=5000&mandate=balanced" alt="SoV-Money Core Verdict" width="1200" height="630" />

<!-- High-Capital $100,000 Water-Filling Redistribution Verdict Card -->
<img src="https://sovforagentss.vercel.app/api/card.svg?amountUsd=100000&mandate=balanced" alt="SoV-Money Core $100K Redistribution" width="1200" height="630" />
```

---

## 9. Limitations & Scope Boundaries

- **No exposed API keys:** `COINGECKO_API_KEY` never enters `public/`, client code, or git history — enforced by `npm test` (`tests/verify.mjs`).
- **No synthetic fallback numbers:** All prices, spreads, NYSE close anchors, and pool reserves come from CoinGecko MCP / API; missing feeds fail closed immediately.
- **Non-custodial execution:** Stateless transaction assembly; transactions are signed exclusively by the user's connected **Solana Wallet Standard** extension or external agent signer.
- **Not financial advice:** Deterministic liquidity and spread filters for treasury execution research.
