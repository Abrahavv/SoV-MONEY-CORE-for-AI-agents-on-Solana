# SoV-Money Core Agents

**Autonomous Hard-Money (Store of Value) MCP Agent, deterministic 3-Gate oracle, and portable Agent Skill enabling AI agents on Solana to preserve treasury capital across Bitcoin, Tokenized Gold, US Treasuries, and Blue-Chip Equities with zero hallucinations, server-enforced `HTTP 403` safety gates, and cryptographic onchain proof.**

| | |
| --- | --- |
| **Live App** | https://sovforagentss.vercel.app |
| **Live MCP Server** | `https://sovforagentss.vercel.app/api/mcp` |
| **Track** | Long Tail: AI Agents with CoinGecko Data (1 Project, 1 Track) |
| **Build Provenance** | **100% New Build (Dec 6–14, 2026)** built from scratch for CoinGecko × Superteam Long Tail |
| **Built by** | **TargetsFi** (`targetsfi`) |
| **Coverage** | **4 Hard-Money Pillars** · **8 Verified Solana SPL Mints** (`cbBTC`, `WBTC`, `XAUt0`, `GLDx`, `USDY`, `SGOVx`, `SPYx`, `NVDAx`) |
| **AI Runtime** | **Autonomous CLI Agent (`agent/treasury-agent.mjs`)** + **Live `/api/mcp` Server** + **`skill/SKILL.md`** over **Official CoinGecko MCP** (`mcp.pro-api.coingecko.com/mcp` / `mcp.api.coingecko.com/mcp`) |
| **Architecture** | **Zero-Build** (`0 npm install`, pure Node 18+ ESM + Vanilla HTML/CSS/SVG + Vercel Functions) |
| **Solana Layer** | **Wallet Standard Devnet Memo Proof** (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) + **Gate-Enforced Mainnet Jupiter Quotes** |
| **Data Attribution** | **Market & onchain data powered by [CoinGecko API](https://www.coingecko.com/en/api)** |
| **License** | Apache-2.0 |

> ### `0 npm install · Autonomous MCP Agent · Official CoinGecko Pro/Public MCP · Server-Enforced 403 Safety Gates · SHA-256 Solana Memo Proof · 14/14 Automated Checks`
>
> Autonomous trading bots, payment agents, and DAO treasuries on Solana already know how to execute swaps — **but they are macroeconomically blind and prone to LLM arithmetic/price hallucinations.** Moving `$10,000–$100,000` into tokenized Gold, US Treasuries, or Equities on Solana during a weekend or into a thin DEX pool routinely destroys **1.5%–4.0%** in hidden spread or pool slippage.
>
> **SoV-Money Core Agents** pairs an autonomous MCP treasury agent (`npm run agent`) with an unbribeable mathematical filter in front of capital execution. Every run queries the **official CoinGecko MCP Server** in real time via Streamable HTTP JSON-RPC (`initialize` → `tools/call: execute`), evaluates 8 Solana SPL mints across **3 Fail-Closed Safety Gates** (Liquidity Depth, Anti-Weekend Spread, Onchain Verification & Reserve Integrity), deterministically redistributes weights via **2.00% pool-cap Water-Filling (`10,000 bps`)**, blocks unsafe swap quotes with **`HTTP 403`**, and seals an independently verified **SHA-256 Proof of Grounded Decision** onto the **Solana Memo Program**.

---

## Live Application Screenshots & Real-Time Verdict Card

### 1. Institutional Oracle Console & `$100K` Stepped Capacity Regime Curve
![SoV-Money Core Oracle Console and Stepped Capacity Curve](docs/screenshots/01-oracle-console.png)

### 2. Gate 1 Pool Depth, Gate 2 Anti-Weekend Spread Radar & Approved Basket
![Gate 1 Liquidity Depth, Gate 2 Spread Radar, and Approved Execution Basket](docs/screenshots/02-gates-and-execution.png)

### 3. Complete 8-Asset Safety Audit Matrix, Agent MCP Studio & Live JSON-RPC Trace
![8-Asset Safety Gate Audit Matrix and Live CoinGecko MCP JSON-RPC Trace](docs/screenshots/03-audit-and-mcp-trace.png)

### 4. Live Server-Rendered Production Verdict Card (`/api/card.svg`)
![SoV-Money Core $100,000 Water-Filling Redistribution Live Verdict](https://sovforagentss.vercel.app/api/card.svg?amountUsd=100000&mandate=balanced)

---

## For Judges & Audit Agents: Verify in 60 Seconds (`0 npm install`)

```bash
# 1. Configure environment (optional Analyst/Pro key stays strictly server-side; works with 0 keys too)
cp .env.example .env

# 2. Run the 14/14 verification suite (offline fail-closed regimes + quote_token math + live MCP + 403 guards + anti-leak)
npm test

# 3. Run the Autonomous MCP Treasury Agent end-to-end ($100,000 Balanced SoV -> independent SHA-256 check -> Jupiter quotes)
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
  • [ 35.06% |   $35,055.37] cbBTC  READY_FOR_SIGNING -> 0.73378 cbBTC via BisonFi -> Scorch -> Whirlpool (impact 0.071%)
  • [ 12.36% |   $12,361.57] GLDx   READY_FOR_SIGNING -> 36.21706 GLDx via Whirlpool -> Raydium CLMM -> BisonFi -> Whirlpool (impact 0.089%)
  • [ 29.21% |   $29,212.81] USDY   READY_FOR_SIGNING -> 25,248.38106 USDY via Whirlpool (impact 0.009%)
  • [ 23.37% |   $23,370.25] NVDAx  READY_FOR_SIGNING -> 182.14292 NVDAx via GoonFi V2 -> Raydium CLMM -> BisonFi -> Meteora DLMM (impact 0.160%)

Attribution   : Market & onchain data powered by CoinGecko API
```

### Connect Any External AI Agent in 1 Command (4 Channels)

```bash
# Channel 1 (Built-in Autonomous CLI Agent): Zero-dependency Node 18+ MCP agent (--json supported)
node agent/treasury-agent.mjs --amount 100000 --mandate balanced

# Channel 2 (Remote MCP Server): Connect Claude Code / Cursor / Windsurf directly to our deterministic MCP Server
claude mcp add --transport http sov-money-core https://sovforagentss.vercel.app/api/mcp
# Exposes 3 tools: evaluate_hard_money_allocation, audit_solana_sov_candidates, quote_solana_execution

# Channel 3 (Stateless Bot REST API): Direct JSON endpoint for Solana Agent Kit / ElizaOS / Python / TS bots
curl -sX POST https://sovforagentss.vercel.app/api/run -H "Content-Type: application/json" -d '{"amountUsd":5000,"mandate":"balanced"}'

# Channel 4 (Portable SKILL.md): Standalone skill directly over Official CoinGecko MCP Server
claude mcp add --transport http coingecko https://mcp.api.coingecko.com/mcp
```

### Before vs. After (Generic Crypto AI Bots vs. SoV-Money Core Agents)

| Dimension | Generic Crypto AI Bots | SoV-Money Core Agents |
| :--- | :--- | :--- |
| **Price & Pool Grounding** | LLM memory or brittle custom scrapers | **Live Official CoinGecko Pro/Public MCP** (`/mcp` Streamable HTTP) + auditable JSON-RPC trace |
| **RWA Weekend & Pool Traps** | Blindly swaps into thin pools or 3% weekend RWA markups | **3 Server-Enforced Safety Gates** (`Pool ≥ $250K & ≤ 2% cap`, `Spread ≤ ±1.50%`, `Verified cgId & Vol > $0`) |
| **Execution Enforcement** | Advisory UI warnings easily bypassed | **Server-side `HTTP 403`** on `/api/jupiter-quote` & `quote_solana_execution` if gates fail or size exceeds 2% pool cap |
| **Capital Math & Precision** | Float drift (`99.99%`, `$99,999.99`) or 100× impact unit errors | **Exact `10,000 bps` Hamilton Water-Filling**, cent-exact USD (`$0.00` drift), `BigInt` `u64` amounts & `quote_token` inversion |
| **Onchain Auditability** | Unverifiable chat logs | **Independent SHA-256 Digest** sealed via **Solana Wallet Standard** on **Memo Program (Devnet)** + **Jupiter Mainnet** quotes |

---

## 1. What It Is

**In one sentence:** An autonomous Hard-Money preservation agent, MCP server, and portable Agent Skill that prevents Solana AI agents from hallucinating prices or losing treasury capital to illiquid pools and weekend RWA spreads.

### Core Capabilities

1. **4 Curated Hard-Money Pillars (8 Verified Solana SPL Mints):** Evaluates two competing institutional issuers per pillar (`cbBTC` vs. `WBTC`, `XAUt0` vs. `GLDx`, `USDY` vs. `SGOVx`, `SPYx` vs. `NVDAx`), prefers direct `USDC`/`USDT` pools `≥ $250K` over cross-asset peg pools, handles `quote_token` 24h ratio inversion accurately, and selects the deepest, tightest-spread winner.
2. **Autonomous MCP Agent (`agent/treasury-agent.mjs`):** Negotiates JSON-RPC 2.0 over `/api/mcp`, audits all 8 candidates, obtains the `10,000 bps` Water-Filling basket, **independently recomputes the canonical `SHA-256` digest**, actively verifies `403` guardrail blocking on failed candidates, and quotes live Jupiter Mainnet execution routes.
3. **Stepped Capacity & Safety-Gate Regime Curve (`$100 → $300K`) + Pure SVG Radars:** Interactive 54-bin stepped stacked chart (`Capacity | Hard-Money Cap` toggle) with shareable URL state (`?amount=100000&mandate=balanced&chart=real`), paired with a **Solana Pool Depth Bar Chart** (`$250K` floor) and a **Center-Zero Anti-Weekend Spread Radar** (`±1.50%` band) — rendered in pure SVG (`0 KB` chart libraries).
4. **Zero-Build Solana Wallet Kit + Devnet Memo Proof + Gate-Enforced Jupiter Routing:** Native **Solana Wallet Standard** multi-wallet selector (`Phantom`, `Solflare`, `Backpack`, `Brave Wallet`) signing an immutable `SOV1|<mandate>|<usd>|<sha256_prefix>` memo on Solana Devnet, plus server-guarded `USDC → SPL` quotes via Jupiter Quote API.
5. **Viral Proof Card Studio (`/api/card.svg` + 1-Click PNG Copy):** Server-rendered `1200×630` SVG Verdict Cards with strict CSP, clickable CoinGecko attribution, pillar colors, and SHA-256 hash ready for X (`Ctrl+V`) and Substack `<img>` embeds.

---

## 2. Deterministic 3-Gate Pipeline & Treasury Mandates

```mermaid
flowchart LR
    A["Input: amountUsd + mandate"] --> B["CoinGecko Pro/Public MCP (/mcp JSON-RPC)"]
    B --> G1["Gate 1: Pool >= $250K & Impact <= 2.00%"]
    G1 --> G2["Gate 2: |DEX - Spot| <= 1.50%"]
    G2 --> G3["Gate 3: Verified cgId, 24h Vol > $0 & Reserve >= $250K"]
    G3 --> R["Water-Filling Redistribution (10,000 bps) or 100% USDC Hold"]
    R --> E["Server 403 Guardrail + Jupiter Quote + SHA-256 Solana Memo"]
```

### Treasury Mandates (Integer Basis Points, Exact Sum = `10,000 bps`)

| Mandate | ID | Bitcoin (`#F7931A`) | Tokenized Gold (`#F5E727`) | US Treasuries (`#38BDF8`) | Blue-Chip Equities (`#14F195`) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Pure Preservation** | `preservation` | `1500` (15%) | `3500` (35%) | `4000` (40%) | `1000` (10%) |
| **Balanced SoV** | `balanced` | `3000` (30%) | `2500` (25%) | `2500` (25%) | `2000` (20%) |
| **Hard-Money BTC/Gold** | `hard_money` | `5500` (55%) | `3500` (35%) | `1000` (10%) | `0` (0%) |

---

## 3. Portable Agent Skill (`skill/SKILL.md`)

Instead of locking logic inside a proprietary backend, [`skill/SKILL.md`](skill/SKILL.md) packages the exact 4 pillars, 8 verified SPL mints, 3 mandates, `quote_token` rules, and 3 fail-closed gate equations so any MCP-capable coding or treasury agent (**Claude Code**, **Cursor**, **Windsurf**, **Codex**) can execute Hard-Money preservation autonomously over CoinGecko's official MCP server or our `/api/mcp` endpoint.

---

## 4. How CoinGecko API & MCP Server are Used

- **3-Tier Official CoinGecko MCP & Pro Fallback (`lib/mcpClient.mjs`):**
  1. **Official CoinGecko Pro MCP (`https://mcp.pro-api.coingecko.com/mcp`)** with server-only `x-cg-pro-api-key` when `COINGECKO_API_KEY` is configured.
  2. **Official CoinGecko Public MCP (`https://mcp.api.coingecko.com/mcp`)** zero-key Streamable HTTP JSON-RPC 2.0 (`initialize` → `tools/call: execute`).
  3. **CoinGecko Pro REST Fallback (`https://pro-api.coingecko.com/api/v3`)** if MCP rate-limits under burst load.
- **Parallel Grounded Queries & `quote_token` Normalization:**
  - `client.simple.price.get({ vs_currencies: 'usd', include_24hr_change: true, ids: ... })` fetches spot reference prices (`bitcoin` and `tether-gold` global 24/7 spot feeds, plus `ondo-us-dollar-yield`, `gold-xstock`, `ishares-0-3-month-treasury-bond-etf-xstock`, `sp500-xstock`, and `nvidia-xstock` global CEX+DEX VWAP feeds).
  - `client.onchain.networks.tokens.multi.getAddresses(mints, { network: 'solana', include: 'top_pools' })` fetches live Solana SPL DEX prices, verified `coingecko_coin_id` mappings, official token icons (`image_url`), 24h volumes, total reserves, and `top_pools` relationships (`<= 8` mints per batch, well under the `30`-address ceiling).
  - `normalizeOnchainTokens` prefers direct `USDC`/`USDT` pools `≥ $250K` over cross-asset peg pools (`cbBTC / WBTC`, `XAUt0 / GLDx`) and mathematically inverts `price_change_percentage.h24` whenever the audited token is `quote_token` in a USD pair.
- **Bounded FIFO Cache (`32` entries, `60s` TTL), Singleflight Coalescing & `Retry-After` Backoff:** Concurrent requests share a single in-flight promise, preventing memory leaks and rate-limit stampedes.

---

## 5. How Solana is Used

- **8 Verified Solana Mainnet Hard-Money SPL / Token-2022 Mints:**
  - **Bitcoin:** `cbBTC` ([`cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij`](https://solscan.io/token/cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij)) · `WBTC` ([`3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh`](https://solscan.io/token/3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh))
  - **Tokenized Gold:** `XAUt0` ([`AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P`](https://solscan.io/token/AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P)) · `GLDx` ([`Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re`](https://solscan.io/token/Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re))
  - **US Treasuries:** `USDY` ([`A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6`](https://solscan.io/token/A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6)) · `SGOVx` ([`XsYD72ntjj7ZwoFDZCDmN2gamTcLpnywqvG7PQN5vCN`](https://solscan.io/token/XsYD72ntjj7ZwoFDZCDmN2gamTcLpnywqvG7PQN5vCN))
  - **Blue-Chip Equities:** `SPYx` ([`XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W`](https://solscan.io/token/XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W)) · `NVDAx` ([`Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh`](https://solscan.io/token/Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh))
- **Proof of Grounded Decision (Solana Memo Program):** Signs `SOV1|<mandate>|<amountUsd>|<sha256_prefix>` via **Solana Wallet Standard** (`Phantom` / `Solflare` / `Backpack` / `Brave`) and broadcasts to `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` on Solana Devnet with a 1-click Solscan verification link.
- **Server-Enforced Jupiter Mainnet Routing (`/api/jupiter-quote` & `quote_solana_execution`):** Validates live 3-gate eligibility (`validateExecutionGuard`) and `≤ 2.00%` primary pool impact server-side (`HTTP 403` on unlisted, gate-rejected, or over-cap trades), normalizes Jupiter's decimal impact ratio into exact `priceImpactPct` (`%`) and `priceImpactBps` (`bps`), and rejects any route exceeding `200 bps` impact.

---

## 6. Built vs. Roadmap

`●` = built & verified · `—` = not claimed.

| Capability | Built & Tested | Roadmap | Status Today |
| :--- | :---: | :---: | :--- |
| **Autonomous MCP Treasury Agent (`agent/treasury-agent.mjs`) + `/api/mcp`** | ● | — | ✅ Live 3-tool MCP server + autonomous CLI agent with independent SHA-256 verification |
| **Official CoinGecko Pro/Public MCP Client + `quote_token` Normalization** | ● | — | ✅ Live JSON-RPC ms trace, singleflight cache, regex/JSON serialization & USDC pool preference |
| **4 Pillars / 8 Solana Mints + Water-Filling 3 Gates + Server `403` Guardrails** | ● | — | ✅ Exact `10,000 bps`, cent-exact USD (`$0.00` drift), `75 bps` cost buffer & `403` execution enforcement |
| **Obsidian Console, Pure SVG Capacity/Spread Radars & Shareable URLs** | ● | — | ✅ Pure SVG (`0 KB` chart libraries), `BigInt` `u64` formatting & `?amount=&mandate=` state sync |
| **Solana Wallet Standard Kit + Devnet Memo + `/api/card.svg` + `SKILL.md`** | ● | — | ✅ Multi-wallet selector, strict-CSP `1200×630` SVG Verdict Card & portable Agent Skill |
| **Automated Multi-Sig Squads v4 Mainnet Vault Execution** | — | ● | Planned post-hackathon for autonomous DAO vaults |

---

## 7. Stack & Repository Layout

```text
SoV-Money Core Agents/
├── package.json             # Zero-dependency Node >=18 ESM manifest (npm start / test / agent)
├── server.mjs               # Zero-dependency Node 18+ static server + API router + security headers
├── vercel.json              # Vercel rewrites (/api/card.svg, /skill/SKILL.md) + security headers
├── .env.example             # Server-only COINGECKO_API_KEY template (0 client exposure)
├── agent/
│   └── treasury-agent.mjs   # Autonomous MCP client agent (4-stage DAG + independent SHA-256 check)
├── skill/
│   └── SKILL.md             # Portable Agent Skill for Claude Code / Cursor / Windsurf / Codex
├── api/
│   ├── mcp.js               # POST/GET /api/mcp -> Streamable HTTP MCP Server (3 tools, <=10 batch guard)
│   ├── run.js               # POST/GET/HEAD /api/run -> deterministic oracle JSON verdict
│   ├── jupiter-quote.js     # GET/HEAD /api/jupiter-quote -> 3-Gate & 2% cap enforced Jupiter quotes
│   └── card.svg.js          # GET/HEAD /api/card.svg -> strict-CSP 1200x630 SVG Verdict Card
├── lib/
│   ├── mcpClient.mjs        # Pro/Public CoinGecko MCP JSON-RPC client, singleflight & quote_token math
│   ├── sovOracle.mjs        # 4 Hard-Money pillars, Water-Filling 3 gates, SHA-256 & 403 execution guard
│   ├── jupiter.mjs          # Normalized Jupiter Quote API client (% + bps + <=200 bps ceiling)
│   └── card.mjs             # Pure SVG 1200x630 Verdict Card renderer with clickable attribution
├── tests/
│   └── verify.mjs           # 14/14 automated offline + live E2E verification & anti-leak suite
├── docs/
│   └── screenshots/         # Real 1440px UI screenshots (console, radars, audit matrix & MCP trace)
└── public/
    ├── index.html           # Institutional console + Open Graph tags + Wallet & Proof Card modals
    ├── style.css            # Obsidian dark tokens (#07080a) + responsive mobile grid
    ├── app.js               # Pure SVG charts, URL state sync, BigInt u64 math, Wallet Standard & Memo
    └── SKILL.md             # Static mirror of skill/SKILL.md (byte-for-byte parity enforced by tests)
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

## 9. What This Repository Will Not Do

- **No exposed API keys:** `COINGECKO_API_KEY` never enters `public/`, client code, or git history — enforced automatically by `npm test` (`tests/verify.mjs`).
- **No synthetic or hallucinated numbers:** Every price, spread, and pool reserve comes live from CoinGecko MCP / API; missing feeds fail closed immediately with zero synthetic fallback caps.
- **No custody of user funds:** 100% stateless verification and user-signed transactions via **Solana Wallet Standard** (`Phantom` / `Solflare` / `Backpack`).
- **No financial advice:** Deterministic mathematical treasury filters for research and autonomous agent safety.
