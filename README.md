# SoV-Money Core Agents

**Deterministic Hard-Money (Store of Value) oracle and portable Agent Skill enabling autonomous AI agents on Solana to preserve capital across Bitcoin, Tokenized Gold, US Treasuries, and Blue-Chip Equities with zero hallucinations, zero hidden weekend spreads, and cryptographic onchain proof.**

| | |
| --- | --- |
| **Live App** | https://sovforagentss.vercel.app |
| **Live MCP Server** | `https://sovforagentss.vercel.app/api/mcp` |
| **Track** | Long Tail: AI Agents with CoinGecko Data |
| **Built by** | **TargetsFi** (`targetsfi`) |
| **Coverage** | **4 Hard-Money Pillars** · **8 Verified Solana SPL Mints** (`cbBTC`, `WBTC`, `XAUt0`, `GLDx`, `USDY`, `SGOVx`, `SPYx`, `NVDAx`) |
| **AI Runtime** | **Dual MCP Architecture**: Consumes **Official CoinGecko MCP** (`https://mcp.api.coingecko.com/mcp`) + Exposes **Live `/api/mcp` Server** & **`skill/SKILL.md`** |
| **Architecture** | **Zero-Build** (`0 npm install`, pure Node 18+ ESM + Vanilla HTML/CSS/SVG + Vercel Functions) |
| **Solana Layer** | **Devnet Memo Proof** (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) + **Mainnet Jupiter Quotes** |
| **Data Attribution** | **Market & onchain data powered by CoinGecko API** |
| **License** | Apache-2.0 |

> ### `Zero-Build (0 npm install) · Official CoinGecko MCP Server · 3 Fail-Closed Safety Gates · SHA-256 Solana Memo Proof · Live /api/card.svg · 0 Leaked Secrets`
>
> Autonomous trading bots, payment agents, and DAO treasuries on Solana already know how to execute swaps — **but they are macroeconomically blind and prone to LLM hallucinations.** Moving `$10,000–$100,000` into tokenized Gold, US Treasuries, or Equities on Solana during a weekend or into a thin DEX pool routinely destroys **1.5%–4.0%** in hidden spread or pool slippage.
>
> **SoV-Money Core Agents** acts as an unbribeable, deterministic mathematical filter in front of capital execution. Every allocation request queries the **official CoinGecko MCP Server** in real time via Streamable HTTP JSON-RPC (`initialize` → `tools/call: execute`), evaluates 8 verified Solana SPL mints across **3 Fail-Closed Safety Gates** (Liquidity Depth, Anti-Weekend Spread, Onchain Security), deterministically redistributes weights in integer basis points (`10,000 bps`), and seals a canonical **SHA-256 Proof of Grounded Decision** onto the **Solana Memo Program**.

---

## Live Visual Previews (Real-Time Production Cards)

![SoV-Money Core Balanced $5,000 Live Verdict](https://sovforagentss.vercel.app/api/card.svg?amountUsd=5000&mandate=balanced)

![SoV-Money Core $100,000 Water-Filling Redistribution Live Verdict](https://sovforagentss.vercel.app/api/card.svg?amountUsd=100000&mandate=balanced)

![SoV-Money Core $250,000 Pool Saturation & USDC Overflow Reserve Live Verdict](https://sovforagentss.vercel.app/api/card.svg?amountUsd=250000&mandate=balanced)

---

## For Judges: Verify in 60 Seconds

```bash
# 1. Configure environment (optional Pro API fallback key stays strictly server-side)
cp .env.example .env

# 2. Run the automated verification suite (MCP live trace, 3 gates, singleflight, SVG cards, anti-leak scan)
node tests/verify.mjs

# 3. Launch the zero-build server (0 npm install required)
node server.mjs
# Open http://localhost:3000
```

### Connect Any Autonomous Agent in 1 Command (3 Channels)

```bash
# Channel 1 (Recommended): Connect Claude Code / Cursor directly to OUR deterministic MCP Server
claude mcp add --transport http sov-money-core https://sovforagentss.vercel.app/api/mcp
# Exposes 3 tools: evaluate_hard_money_allocation, audit_solana_sov_candidates, quote_solana_execution

# Channel 2: Direct REST JSON API for Solana Agent Kit / ElizaOS / Python / TS bots
curl -sX POST https://sovforagentss.vercel.app/api/run -H "Content-Type: application/json" -d '{"amountUsd":5000,"mandate":"balanced"}'

# Channel 3: Portable SKILL.md directly over Official CoinGecko MCP Server
claude mcp add --transport http coingecko https://mcp.api.coingecko.com/mcp
```

### Before vs. After (Generic Crypto AI Bots vs. SoV-Money Core Agents)

| Dimension | Generic Crypto AI Bots | SoV-Money Core Agents |
| :--- | :--- | :--- |
| **Price & Pool Grounding** | LLM memory or brittle custom REST scrapers | **Live Official CoinGecko MCP Server** (`/mcp` Streamable HTTP) + auditable JSON-RPC trace |
| **RWA Weekend & Pool Traps** | Blindly swaps into thin pools or 3% weekend RWA premiums | **3 Fail-Closed Safety Gates** (`Pool ≥ $250K & ≤ 2% impact`, `Spread ≤ ±1.50%`, `24h Vol > $0`) |
| **Failure Handling** | Crashes or emits broken weights (`99.9%`) | **Water-Filling 2.00% pool-cap rebalance (`10,000 bps`)** + **USDC Overflow Reserve** |
| **Onchain Auditability** | Unverifiable chat logs | **Canonical SHA-256 Digest** sealed via **Solana Wallet Kit** on **Memo Program (Devnet)** + **Jupiter Mainnet** quotes |
| **Portability & Footprint** | Heavy LangChain / React / Webpack stacks | **0 `npm install`**, pure SVG visual terminal + portable **`skill/SKILL.md`** + live **`/api/card.svg`** |

---

## 1. What It Is

**In one sentence:** An institutional Hard-Money preservation oracle and portable Agent Skill that prevents Solana AI agents from hallucinating prices or losing treasury capital to illiquid pools and weekend RWA spreads.

### Core Capabilities

1. **4 Curated Hard-Money Pillars (8 Verified Solana SPL Mints):** Evaluates two competing institutional issuers per pillar (`cbBTC` vs. `WBTC`, `XAUt0` vs. `GLDx`, `USDY` vs. `SGOVx`, `SPYx` vs. `NVDAx`) and selects the highest-liquidity, tightest-spread winner.
2. **Stepped Capacity & Safety-Gate Regime Curve (`$100 → $300K`) + Pure SVG Radar Charts:** Interactive 54-bin stepped stacked chart (`Capacity | Hard-Money Cap` toggle) visualizing exact 2.00% Solana pool saturation & water-filling across capital tiers, paired with a **Solana Pool Depth Bar Chart** (`$250K` floor marker) and a **Center-Zero Anti-Weekend Spread Radar** (`±1.50%` safe corridor) — all rendered in pure SVG (`0 KB` chart libraries).
3. **Live Auditable CoinGecko MCP Trace:** Every execution displays the exact JSON-RPC steps (`mcp.initialize` → `mcp.tools/call(execute)`), endpoint URL, HTTP status, and millisecond latency.
4. **Zero-Build Solana Wallet Kit + Devnet Memo Proof + Mainnet Jupiter Routing:** Native **Solana Wallet Standard** multi-wallet selector (`Phantom`, `Solflare`, `Backpack`, `Brave Wallet`) with Connect, Copy Address, and Disconnect — signing an immutable `SOV1|<mandate>|<usd>|<sha256_prefix>` memo and broadcasting directly to Solana Devnet, plus live `USDC → SPL` quotes via Jupiter Quote API.
5. **Viral Proof Card Studio (`/api/card.svg` + 1-Click PNG Copy):** Server-rendered `1200×630` SVG Verdict Cards with pillar colors, SHA-256 hash, and CoinGecko attribution ready for X (`Ctrl+V`) and Substack `<img>` embeds.

---

## 2. Deterministic 3-Gate Pipeline & Treasury Mandates

```mermaid
flowchart LR
    A["Input: amountUsd + mandate"] --> B["CoinGecko MCP (/mcp JSON-RPC)"]
    B --> G1["Gate 1: Pool >= $250K & Impact <= 2.00%"]
    G1 --> G2["Gate 2: |DEX - Spot| <= 1.50%"]
    G2 --> G3["Gate 3: 24h Vol > $0 & Verified Reserve"]
    G3 --> R["Integer Bps Redistribution (10,000 bps) or 100% USDC Hold"]
    R --> P["SHA-256 Digest + Solana Memo + /api/card.svg"]
```

### Treasury Mandates (Integer Basis Points, Exact Sum = `10,000 bps`)

| Mandate | ID | Bitcoin (`#F7931A`) | Tokenized Gold (`#F5E727`) | US Treasuries (`#38BDF8`) | Blue-Chip Equities (`#14F195`) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Pure Preservation** | `preservation` | `1500` (15%) | `3500` (35%) | `4000` (40%) | `1000` (10%) |
| **Balanced SoV** | `balanced` | `3000` (30%) | `2500` (25%) | `2500` (25%) | `2000` (20%) |
| **Hard-Money BTC/Gold** | `hard_money` | `5500` (55%) | `3500` (35%) | `1000` (10%) | `0` (0%) |

---

## 3. Portable Agent Skill (`skill/SKILL.md`)

Instead of locking logic inside a proprietary backend, [`skill/SKILL.md`](skill/SKILL.md) packages the exact 4 pillars, 8 verified SPL mints, 3 mandates, and 3 fail-closed gate equations so any MCP-capable coding or treasury agent (**Claude Code**, **Cursor**, **Windsurf**, **Codex**) can execute Hard-Money preservation autonomously over CoinGecko's official MCP server.

---

## 4. How CoinGecko API & MCP Server are Used

- **Official CoinGecko MCP Server (`lib/mcpClient.mjs`):** Connects directly to `https://mcp.api.coingecko.com/mcp` via Streamable HTTP JSON-RPC 2.0 (`initialize` followed by `tools/call` on `execute`), running parallel SDK queries inside CoinGecko's container:
  - `client.simple.price.get({ vs_currencies: 'usd', include_24hr_change: true, ids: ... })` for real-world spot reference prices (`bitcoin`, `tether-gold`, `ondo-us-dollar-yield`, `gold-xstock`, `sp500-xstock`, `nvidia-xstock`).
  - `client.onchain.networks.tokens.multi.getAddresses(mints, { network: 'solana', include: 'top_pools' })` for real-time Solana SPL DEX prices, official token icons (`image_url`), 24h volumes, total reserves, and primary pool liquidity.
- **Singleflight Coalescing & 60s In-Memory Cache:** Concurrent requests share one in-flight MCP promise, preventing rate-limit stampedes.
- **Server-Side Pro Analyst Fallback:** If the public MCP endpoint rate-limits, `lib/mcpClient.mjs` seamlessly falls back to `https://pro-api.coingecko.com/api/v3` using `COINGECKO_API_KEY` stored strictly in server environment variables.

---

## 5. How Solana is Used

- **8 Verified Solana Mainnet Hard-Money SPL Mints:**
  - **Bitcoin:** `cbBTC` ([`cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij`](https://solscan.io/token/cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij)) · `WBTC` ([`3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh`](https://solscan.io/token/3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh))
  - **Tokenized Gold:** `XAUt0` ([`AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P`](https://solscan.io/token/AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P)) · `GLDx` ([`Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re`](https://solscan.io/token/Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re))
  - **US Treasuries:** `USDY` ([`A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6`](https://solscan.io/token/A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6)) · `SGOVx` ([`XsYD72ntjj7ZwoFDZCDmN2gamTcLpnywqvG7PQN5vCN`](https://solscan.io/token/XsYD72ntjj7ZwoFDZCDmN2gamTcLpnywqvG7PQN5vCN))
  - **Blue-Chip Equities:** `SPYx` ([`XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W`](https://solscan.io/token/XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W)) · `NVDAx` ([`Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh`](https://solscan.io/token/Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh))
- **Proof of Grounded Decision (Solana Memo Program):** Signs `SOV1|<mandate>|<amountUsd>|<sha256_prefix>` with `window.solana` (Phantom / Solflare / Backpack) and broadcasts to `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` on Devnet with a 1-click Solscan verification link.
- **Allowlisted Jupiter Mainnet Routing (`/api/jupiter-quote`):** Fetches live `USDC → Approved Mint` quotes and swap routes strictly restricted to the 8 verified Hard-Money SPL mints (`403` on any unverified token).

---

## 6. Built vs. Roadmap

`●` = built & verified · `—` = not claimed.

| Capability | Built & Tested | Roadmap | Status Today |
| :--- | :---: | :---: | :--- |
| **Live Official CoinGecko MCP Client (`/mcp` JSON-RPC) + Pro Fallback** | ● | — | ✅ Live with auditable ms trace & singleflight cache |
| **4 Pillars / 8 Solana SPL Mints + Water-Filling 3 Safety Gates** | ● | — | ✅ Exact `10,000 bps`, 2.00% pool cap & cent-exact USD math |
| **Institutional Masthead, Stepped Capacity Chart, SVG Radars & Asset Icons** | ● | — | ✅ Pure SVG (`0 KB` chart libraries) + CoinGecko CDN icons |
| **Solana Wallet Kit (Connect/Disconnect) + Devnet Memo + Jupiter Quotes** | ● | — | ✅ Wallet Standard multi-wallet selector + Devnet SOL helper |
| **Live `/api/card.svg` + 1-Click PNG Share to X + `skill/SKILL.md`** | ● | — | ✅ Server-rendered `1200×630` SVG & portable Agent Skill |
| **Automated Multi-Sig Squads v4 Mainnet Vault Execution** | — | ● | Planned post-hackathon for autonomous DAO vaults |

---

## 7. Stack & Repository Layout

```text
SoV-Money Core Agents/
├── server.mjs               # Zero-dependency Node 18+ static server + API router
├── vercel.json              # Vercel rewrites (/api/run, /api/jupiter-quote, /api/card.svg)
├── .env.example             # Server-only COINGECKO_API_KEY & SOLANA_DEVNET_RPC_URL template
├── skill/
│   └── SKILL.md             # Portable Agent Skill for Claude Code / Cursor / Codex
├── api/
│   ├── mcp.js               # POST/GET /api/mcp -> Streamable HTTP MCP Server (3 deterministic tools)
│   ├── run.js               # POST/GET /api/run -> deterministic oracle JSON verdict
│   ├── jupiter-quote.js     # GET /api/jupiter-quote -> allowlisted Jupiter Mainnet quotes
│   └── card.svg.js          # GET /api/card.svg -> live 1200x630 SVG Verdict Card
├── lib/
│   ├── mcpClient.mjs        # Streamable HTTP JSON-RPC CoinGecko MCP client + singleflight
│   ├── sovOracle.mjs        # 4 Hard-Money pillars, 3 mandates, Water-Filling 3 gates & SHA-256
│   ├── jupiter.mjs          # Shared allowlisted Jupiter Quote API client
│   └── card.mjs             # Pure SVG 1200x630 Verdict Card renderer
├── tests/
│   └── verify.mjs           # Automated E2E verification suite (gates, icons, SVG, anti-leak)
└── public/
    ├── index.html           # Institutional console + Open Graph tags + Proof Card Studio
    ├── style.css            # Obsidian dark tokens (#07080a) + pillar color palette
    └── app.js               # Pure SVG charts, asset icons, Solana Memo signing & Jupiter quotes
```

---

## 8. Local Setup & Live Embed Example

```bash
cp .env.example .env
node tests/verify.mjs
node server.mjs
```

### Live Newsletter / Substack / GitHub Verdict Card Embed

```html
<!-- Balanced $5,000 Verdict Card -->
<img src="https://sovforagentss.vercel.app/api/card.svg?amountUsd=5000&mandate=balanced" alt="SoV-Money Core Verdict" width="1200" height="630" />

<!-- High-Capital $100,000 Redistribution Verdict Card -->
<img src="https://sovforagentss.vercel.app/api/card.svg?amountUsd=100000&mandate=balanced" alt="SoV-Money Core $100K Redistribution" width="1200" height="630" />
```

---

## 9. What This Repository Will Not Do

- **No exposed API keys:** `COINGECKO_API_KEY` never enters `public/` or client code — enforced automatically by `node tests/verify.mjs`.
- **No hallucinated numbers:** Every price, spread, and pool reserve comes live from CoinGecko MCP / API; missing feeds fail closed immediately.
- **No custody of user funds:** 100% stateless verification and user-signed transactions via **Solana Wallet Standard** (`Phantom` / `Solflare` / `Backpack`).
- **No financial advice:** Deterministic mathematical treasury filters for research and autonomous agent safety.
