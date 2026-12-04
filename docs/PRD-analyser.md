# Global Fin: Analyser release PRD

Status: draft v3 (owner decisions of 2026-12-01 applied, risk profile decided) · Owner: Rishab Gupta · Date: 2026-12-01
Extends: `docs/PRD.md` (tabs in section 6, visual standards in 6.8). Where this document and `PRD.md` disagree, this one wins for the four tabs below.
Design reference: `mockup/analyser.html` (clickable mock, sample data only).
Platforms: responsive web app. Mobile bottom bar, desktop sidebar.

---

## 0. How to read this

- Sections 1 to 3: why, who, and what is in or out.
- Section 4: the information architecture and the decisions already visible in the mock.
- Section 5: each tab, with KPIs, filters, placement and states.
- Section 6: the recommendation engine. This is the core of the release.
- Sections 7 and 8: data, calculations and tax rules.
- Sections 9 to 12: design standards, risks, phasing, metrics, open questions.

Every KPI has a formula and a source. Every recommendation has an input, a threshold, a rupee-impact formula and the words shown to the user.

---

## 1. Problem and goals

### 1.1 Problem
Global Fin records what a user bought, sold and earned, and calculates realised gains and tax. It does **not** know what holdings are worth today (no prices, NAV, unrealised P/L or XIRR). It tells users about the past, not what to do next. There is little here a user would pay for.

### 1.2 Goals
1. Show the **current** picture: net worth, unrealised P/L, annualised return (XIRR).
2. Make tax visible **before** it is paid: what has been taxed this year, what would be taxed if sold, how much exemption is left.
3. Turn that into **specific, quantified ideas**: do this, by this date, to save about this much.
4. Keep every number traceable to the user's own records or a named public source.

### 1.3 Non-goals (this release)
- Buy or sell stock tips, price targets, or any prediction.
- Placing orders. The app only tells users what to consider.
- Filing taxes or generating ITR schedules (existing CSV export stays).
- Push, email or SMS alerts. In-app signals only (amber dot on Analyser, Top insights on Home, banners). Alerts are a later phase.
- Paywall and pricing. Deliberately left out (decision, Dec 2026). The tab design must work with or without gating later.
- Surcharge, indexation (pre-2024 assets), and carry-forward of past-year losses. Stated as approximations in the UI (section 8.4). Loss carry-forward is a future-plan item because it needs past-year return data the app does not hold.

### 1.4 Success metrics
| Metric | Target after 90 days | Why |
|---|---|---|
| Users opening Analyser at least weekly | 40% of active users | The tab is the star feature |
| Ideas marked "Done" or acted on | 15% of ideas shown | Ideas are useful, not noise |
| Ideas dismissed without opening | below 50% | Relevance |
| Holdings with a current price | 95% of listed holdings | Everything else depends on it |
| Users who connect or import data after seeing Analyser | 20% lift | Analyser pulls data in |

Targets are starting hypotheses to be revised after the first month of real data.

---

## 2. Users and jobs to be done

**Primary user:** a self-directed Indian retail investor with stocks, a few mutual funds, some FDs, gold, maybe a property or PPF, spread over two or three platforms (Zerodha, Groww, a bank). Not a trader. Checks the app a few times a week.

| Job | Today | After this release |
|---|---|---|
| "How much am I worth, and am I doing well?" | Cost and gains only | Net worth, XIRR vs Nifty 50, return by category |
| "How much tax will I pay this year?" | Realised gains tab | Estimate plus how to reduce it |
| "Should I sell this now or wait?" | Guess | "Turns long-term in 15 days, saves about ₹780" |
| "Is my money in the right places?" | Mix donut | Allocation vs a target for the user's risk profile |
| "Am I paying too much in costs?" | Not shown | Brokerage by platform, fund expense drag |

---

## 3. Scope by phase

| Phase | Contents |
|---|---|
| **P0 Foundation** | Price and NAV ingestion; current value, unrealised P/L, XIRR; Home and Holdings KPIs; term badges; manual-value dates |
| **P1 Analyser** | Performance, Tax, Costs segments; tax ideas (LTCG harvest, wait-to-long-term, loss harvest); Activity additions (maturity, value update); profile risk setting |
| **P2 Ideas** | Fund ideas (lagging fund vs peers, Direct vs Regular), allocation drift, concentration, stale values; snooze and reminders; email or push alerts |
| **Later** | Zerodha Kite price feed for connected users, benchmark per category, goal tracking, family view |

P0 ships first because nothing in the Analyser is true without prices.

---

## 4. Information architecture

### 4.1 Navigation (matches the mock)
Four tabs plus a primary Add action.

| Slot | Mobile bottom bar | Desktop sidebar |
|---|---|---|
| 1 | Home | Add button (top) |
| 2 | Holdings | Home |
| 3 | **+ Add** (centre, filled) | Holdings |
| 4 | Analyser (small amber dot when new ideas exist) | Analyser ("New" tag) |
| 5 | Activity | Activity |

Changes from `PRD.md` section 6.1: the **Gains** tab is retired. Its three views move into the Analyser Tax segment (summary and tax events) and Activity (sale and misc rows). The "+" button stays, as before.

**As built (slice D):** Gains is no longer a tab in the phone bar or the sidebar. Its pages still exist and are reached from **Activity** ("Gains and export", top right) and from the Analyser **Tax** view (link under Tax events). The Analyser tab stays lit while on a Gains page. Recording a sale now lands on Activity, where it appears, instead of on the Gains Sales list. Moving the Gains pages' content fully into Activity and the Tax view is still open.

### 4.2 Profile and settings
Reached from the avatar (top-right on mobile, "My profile" box at the bottom of the sidebar). One menu, same on both: Profile, Tax settings, Connected platforms, Platforms and tags, Preferences, Data and export, About, Appearance (light or dark), Sign out. Unchanged from today except Preferences gains **risk profile** and **default target allocation**.

### 4.3 Global controls
- **Hide amounts (eye):** top-right of every page header. **Amounts are hidden by default on every load and refresh.** The choice is not saved and never changes when moving between tabs. Only the eye button changes it. It covers rupee figures in cards and in plain text (idea titles, explanations, sheets). Percentages stay visible.
- **Theme:** light or dark. Toggle in the mobile top bar, the desktop sidebar and the profile menu. Saved on the device. Icon shows the mode you would switch to.
- **Filters:** category and platform, in a bottom sheet (mobile) or inline (desktop). They apply to Home, Holdings and Analyser Performance. Active filters show as removable chips.
- **Data freshness line** under page titles: "Prices as of 27 Oct 2026 close · AMFI NAV". Shown whenever a number depends on a price.

---

## 5. Tab specifications

Terminology used everywhere: **Invested** = sum of lot cost (buys + fees). **Value** = quantity × latest price (or the manual value). **Unrealised P/L** = Value − Invested. **Return %** = Unrealised P/L ÷ Invested. **XIRR** = annualised, money-weighted return from dated cash flows (section 7.2).

### 5.1 Home: watch the whole picture

**Purpose:** a 10-second answer to "how am I doing and is anything needing attention".

| Order | Block | Content |
|---|---|---|
| 1 | Header | Title, data freshness line, eye button |
| 2 | Filter row | Filters button and chips; FY selector (right) |
| 3 | Net worth hero | Value, today's change (₹), sparkline, period 1M / 6M / 1Y / All with change over the period |
| 4 | KPI row 1 | Invested · Unrealised P/L (₹ and %) · XIRR |
| 5 | KPI row 2 | Realised (selected FY) · Estimated tax (selected FY) · Exemption left |
| 6 | Top insights | Top 3 ideas by rupee impact, count of the rest, "See all" opens Analyser > Ideas |
| 7 | Allocation | Donut by Category, Exposure or Platform, on current value |
| 8 | Today's movers | Two biggest gainers, two biggest losers, with % and ₹ |
| 9 | Coming up | Maturities and "lot turns long-term" dates, next four |

**Rules**
- XIRR on Home **excludes real estate** (no market price). Caption says "excl. property".
- Net worth includes everything, using manual values for assets without a market price.
- The sparkline is built from daily portfolio value; before enough history exists, show it from the first price date and say so.
- On mobile the KPI rows are 3 columns; large numbers use compact form (₹7.31L, ₹1.2Cr) below 420px.

### 5.2 Holdings: what I own

**Purpose:** the full list, now with value and tax term on each card.

**Summary card (Groww-style):** **Current value** large at the top, with the eye button; under it **Invested value**, **Total returns** (₹ and %) and **1D returns** (₹ and %). Footer: "N of M holdings valued · K left out (₹X invested, no price or value yet) · Prices as of <date>".

**One rule keeps the numbers honest:** Current value, Invested value and Total returns are all computed over the **same valued holdings**, so Total returns is always exactly Current value minus Invested value, whatever filter or search is on. Holdings with no price or manual value are left out of all three and reported in the footer, never mixed into Invested. Home uses the same rule. Before any holding is valued, the page keeps the plain "Total invested" strip. The Refresh prices button sits in the page header next to Import trades and Sync.

**Card content:** name; category and platform; current value and today's % change; badges (term, manual value, stale, Regular plan); Unrealised ₹ and %; average cost → current price; XIRR.

**Term badge logic**
| Badge | When |
|---|---|
| Long-term (green) | every lot is past its long-term date |
| Part long-term (green) | some lots are |
| Short-term (red) | none are |
| Long-term in Nd (amber) | a lot with a gain turns long-term within 30 days (the nearest date) |
| Flat 30% | crypto (no term rule) |
| Interest income | FD, RD, PPF, EPF (no capital-gains term) |

**Search:** name. **Filter chips:** All · Short-term · Long-term · Turning long ≤30d · In gain · In loss. **Sort:** Value (default), P/L ₹, P/L %, XIRR, Today, Name. **Plus** the global category and platform filters.

**Detail (tap a card):** per-lot rows (quantity, price, date, gain, term status and the date it turns long-term), "unrealised tax if sold today". The existing Overview, Lots, Sales, Events and Info tabs stay on the full detail page.

**States:** no prices yet (show cost only, banner "Prices will appear after the next update"); stale manual value (amber badge when over 90 days); price missing for one holding (show "—" for value and exclude from totals, with a count in the strip).

### 5.3 Analyser: the star tab

Four segments in one row: **Performance · Tax · Costs · Ideas** (with a count badge on Ideas). The segment stays when switching tabs and back within a session.

#### 5.3.1 Performance
**As built (slice B):** the benchmark dropdown, a **Return by category** toggle (Return %, XIRR, Gain), what added and cost most, the mix against a reference profile (a preview, not saved until the risk questionnaire ships), and concentration. **Not built yet:** category and platform filters, and the 1Y / 3Y / 5Y windows. A window needs the portfolio's value on the start date, and the app does not store historical prices, so the return is shown **since the first investment**, with that date on screen.

| Block | What it shows | Notes |
|---|---|---|
| Your return vs benchmark | Your XIRR since the first investment, and what the **same money, put in and taken out on the same days, would have earned in the benchmark**, with the gap in points | Excludes real estate and holdings with no value. **Dropdown, default Nifty 50**: Nifty 50, Nifty 500, Nifty Midcap 150, Nifty Smallcap 250, Sensex. The benchmark is a Direct Growth index fund's NAV history, which reinvests dividends and costs about 0.2% a year. If that fund is younger than the first investment, the card says so instead of showing a number |
| **Return by category** | One row per category with a **Rank by** switch: **XIRR** (default), **Return %**, **₹ Gain**. Rank numbers (#1, #2 ...) sit beside each row except under ₹ Gain. Under each bar: "₹ invested → ₹ now · ₹ gain · % · XIRR" | **Ranked by XIRR** (see the rule below). A category with under 90 days of history or no annual return (real estate) is not ranked and is listed underneath with the reason. ₹ Gain is a size view and is never ranked. |
| What drove your gains | Biggest contributors and drags in ₹, with each holding's return % beneath | Top 3 and bottom 2 |
| Allocation vs target | Equity, Debt, Gold, Crypto actual vs target, for Conservative, Balanced or Aggressive. Real estate excluded | Amber when 10 or more points from target |
| Concentration | Top-5 share, largest holding and its share, number of equity names | Flags in Ideas, not here |
| **Spread within categories** (phase 2) | Inside listed stocks: largest stock and top 5 as a share of listed stocks, with the 15% and 60% marks. Inside equity funds: share by AMFI category, with funds in the same category counted | Flags when triggered and links to the Spread ideas. See 6.8 |

**Which measure ranks the categories (decided 2026-12-04): XIRR.** ₹ Gain only rewards the biggest holding, so a ₹4L gain on property says little next to a 27% return on funds. Return % fixes the size problem but ignores when each rupee went in and what was already sold, so two categories with the same Return % can differ a lot if one was bought recently. XIRR counts the dates of every purchase, sale and dividend, so it is the fairest single number to rank on. Rules: rank only categories with at least 90 days of history (`MIN_XIRR_DAYS`); if no category qualifies, rank by Return %; ties keep the larger category first. Return % and ₹ Gain stay one tap away. Why this is shown: an (i) on the card.

#### 5.3.2 Tax
Filter: financial year (current and previous).

| Block | What it shows |
|---|---|
| Estimated tax | Total for the FY, including 4% cess. Caption lists what is not modelled |
| Three KPIs | Short-term gain (20%) · Long-term gain (12.5% above ₹1.25L) · Crypto and slab-rate income |
| LTCG exemption | ₹1.25L used and left, progress bar, link to the harvest idea (current FY only) |
| If you sold everything today | Estimated tax on all unrealised gains after the exemption left |
| Tax events | Each taxed item: date, name, type badge (LTCG, STCG, Crypto 30%, Slab rate), amount |
| Losses you can use | Unrealised short-term losses that could offset gains |

#### 5.3.3 Costs
Filter: financial year.

| Block | What it shows |
|---|---|
| Fees you have recorded | Total fees in the year, and **how many trades have a fee recorded**. When some do not, the card says what you really paid is higher |
| Three KPIs | Value traded · Trades · Fees as a share of value traded (shown only when most trades have a fee recorded, otherwise "–", since it would understate the cost) |
| By platform | Trades, value traded and fees per platform. A platform with trades but no fee data says **Not recorded**, never ₹0. Brokerage typed on misc entries shows as its own row |
| Tax paid for selling early | Extra tax in the year from selling at a gain before the long-term date, against the same gain after it, with the biggest sales listed |
| Regular-plan funds | Funds held in a Regular plan, with the note that the saving needs expense ratios |

**Why the emphasis on coverage.** The Zerodha P&L and Groww order-history imports carry no brokerage, STT or other charges, so a recorded-fees total can be a small fraction of the real cost. On the owner's own data, 60 of 61 trades in FY 2026-27 had no fee. The view therefore reports coverage first and leads with the one cost the records fully support, the tax paid for selling early. Trades shared across platforms are split by the units taken from each.

**Not built yet:** the Regular-versus-Direct saving in rupees (needs each fund's expense ratio, which has no free source wired in), platform fee comparison, and estimated statutory charges.

#### 5.3.4 Ideas
See section 6 for the engine. Screen layout:
1. Hero: "You could save about ₹X in tax" and the split of ideas by type.
2. Chips: All · Tax · Performance · Risk · Costs (each with a count).
3. Idea cards, sorted by rupee impact, then priority.
4. "Show N hidden ideas" if any were dismissed or snoozed.
5. Disclaimer, always visible at the bottom (section 6.6).

#### 5.3.5 Funds (phase 2)
A new Analyser segment, between Costs and Ideas: **Performance, Tax, Costs, Funds, Ideas.** It rates each mutual fund the user holds against its own category. Full rules in 6.8.

| Block | What it shows | Notes |
|---|---|---|
| Summary | "N funds" with a count of Excellent, Good, Average and Poor | (i) explains the rating rule |
| Rating filter | All, Excellent, Good, Average, Poor | Counts on each chip |
| Fund card | Name, AMFI category, plan (Direct or Regular), value, **rating badge**, 1Y, 3Y and 5Y returns, the 3Y gap to the category median, "3-year rank 14 of 24", data date | Regular plans are rated against the category's Direct funds and say so |
| Peer funds | On Average and Poor funds: "See peer funds" opens up to 3 funds with their 1Y, 3Y, 5Y and the **tax to switch** from the user's fund | Same category, Direct Growth, higher 3Y return, at least 3 years of history. Never "best" or "top pick" |
| Footer | "Past returns do not guarantee future returns. Not a recommendation" | Always visible with the peer list |

**As built (slice G):** the Funds segment, ratings, the category median, peers with the tax to switch (the real engine on a simulated sale of the whole holding), and an **Update fund data** button, all as above. Data: one new table `fund_returns` (`scripts/p1-funds.sql`) holding 1, 3 and 5 year returns for the funds held and the Direct Growth funds of the same AMFI categories. The daily job fetches history from mfapi.in after the prices (45 seconds at most, five at a time, funds not fetched in the last 7 days, held funds first) and carries on the next day; the button does the same on demand. A live check found 30 Flexi Cap Direct Growth schemes, fetched 15 in about a second. AMFI keeps plan and option in separate columns, so the app builds the full scheme name from them to tell Direct Growth. If the table is missing the segment says so; funds with no data yet show Data not available. **Not built:** the lagging-fund idea in the Ideas tab (slice H).

States: Excellent (strong green), Good (green), Average (amber), Poor (red); also **Too new** (under 1 year), **Not enough peers** (category under 8 funds) and **Data not available** (history could not be fetched), all neutral and never guessed.


### 5.4 Activity: everything that happened

**Purpose:** one feed of trades, income, corporate events, maturities and value changes.

**Summary:** Dividends (FY) · Interest (FY) · Fees paid · Trades.

**Types:** Buy · Sell · Dividend · Interest · Bonus · Split · Maturity · Value update · Import. (Buyback stays a flagged Sell.) New in this release: **Maturity** and **Value update**.

**Filters:** search; type chips; source (All, Kite, Import, Manual). **Grouping:** by month, with count. **Row:** icon, title, date · type · source, amount (green in, red out, "Event" badge for bonus and split); tap to expand the detail line.

**Add menu** (the "+"): Add investment · Add sale · Buy · Add misc / dividend · Bonus or split · Maturity · Update value · Import. All open existing flows except the two new ones.

**New: Maturity.** Records an FD, RD or bond paid out: amount received, interest portion, date. The interest portion becomes income taxed at slab rate in the year of receipt. The holding is closed.

**New: Value update.** For assets without a market price (FD, gold coin, property, PPF, other): asset, new value, as-of date. Each update is kept as a dated entry so net worth history is correct. Assets show "updated N days ago", amber after 90 days.

**As built (slice D).** Both are reached from the Add menu (**Record maturity**, **Update value**) and show in the feed.
- **Maturity:** a page lists deposits and bonds (soonest due first); picking one opens a form with the date paid out and the **amount received**. It records the ordinary closing sale of everything held at that amount, so the interest is income taxed at the slab rate and appears in Tax. The feed labels the sale of an FD or RD a Maturity, and a bond sale a Maturity only from its maturity date. The form shows the interest earned before saving.
- **Value update:** one page lists every holding with no market price, those with no value first, then the oldest estimates (marked old after 90 days), each with a value and date field. Each entry is kept with its date (entering the same day again corrects it) and shows in the feed as a Value update with no cash movement.
- **Not built:** an Interest entry type (interest is still typed as a misc entry), and a Buy shortcut in the Add menu (Add investment covers it).

---

## 6. Recommendation engine ("Ideas")

### 6.1 Principles
1. **Rules, not guesses.** Each idea is a deterministic function of the user's data and public prices. No forecasts.
2. **Quantified.** Every idea shows an estimated rupee effect, or a plain signal if it cannot be put in rupees.
3. **Explained.** Each has a one-line title, a "why", and a detail table so the user can check the working.
4. **Actionable but not executing.** The button opens the plan; nothing is sold or bought by the app.
5. **Quiet.** An idea disappears when it is no longer true, and can be snoozed (30 days) or dismissed.

### 6.2 Idea card anatomy
Type badge and icon · title (what to do and how much) · impact row ("Estimated impact ₹X, why it counts") or "Signal" row · why text (two lines) · actions: primary (opens plan sheet), Done, Snooze, Dismiss.

States: new, snoozed (hidden until date), dismissed (hidden until the user restores), done (greyed, not counted in totals), expired (condition no longer true; removed with no fuss).

### 6.3 Tax ideas (P1)

| ID | Idea | Trigger | Impact formula | User sees |
|---|---|---|---|---|
| T1 | **Book gains tax-free** (harvest LTCG) | Long-term lots in listed equity or equity funds with unrealised gain, and exemption left > 0 | `min(Σ eligible gain, exemption left) × 12.5% × 1.04` = future tax saved | "Book ₹86,642 of long-term gain tax-free before 31 Mar" |
| T2 | **Wait to turn long-term** | Lot with unrealised gain becomes long-term in 1 to 30 days | `(short rate − long rate) × lot gain × 1.04` | "Hold INFY for 15 more days before selling" |
| T3 | **Offset gains with a loss** | Unrealised short-term loss, and short-term gains this FY | `min(loss, STCG this FY) × 20% × 1.04` | "Sell TATASTEEL to offset ₹5,200 of short-term gains" |
| T4 | **Slab-rate timing** (P2) | Debt fund or FD interest with a maturity or redemption date near 31 Mar | Rule-specific; shown as a signal until validated | "Interest on this FD falls in two tax years if it matures after 1 Apr" |
| T5 | **FY-end reminder** (P2) | From 45 days before 31 Mar, if exemption left > ₹10,000 | n/a | In-app only: banner on Home and the Tax tab, "₹99,000 of tax-free gain will expire on 31 Mar". No push or email |

Notes
- **T1 eligibility:** only gains on listed equity shares and equity-oriented funds qualify for the ₹1.25L exemption. Gold ETFs, debt funds, property and crypto do not. The mock correctly excludes the gold ETF.
- **T1 mechanics shown in the plan sheet:** the lots (oldest first, matching how the app already assigns sales), the gain per lot, exemption left, and costs to expect (brokerage, STT, price movement while out of the market). The sheet states that rebuying resets the cost price. India has no explicit wash-sale rule for this, but the user should confirm with a tax professional. This wording is on the legal review list (section 10).
- **T2 timing:** the code treats a lot as long-term only when held **more than** the period (`longTermMonths` in `taxRules.ts`), so the "turns long-term" date is the day after the anniversary. The app has no such helper yet; add `longTermFrom(buyDate, assetType)` next to the rules.
- **T2 rates by asset:** equity and equity funds 20% short vs 12.5% long. Gold and similar assets use the user's slab rate for short-term (from Tax settings) vs 12.5%. Physical gold and property need 24 months, listed assets 12 months. Rates and periods come from one source, `src/domain/taxRules.ts`, not from the idea code.
- **T3 order of set-off:** short-term losses offset short-term gains first, then long-term gains. Long-term losses offset long-term gains only. Unused losses carry forward 8 years if the return is filed on time; carry-forward is described in text, not computed.

### 6.4 Performance and risk ideas (P2)

| ID | Idea | Trigger | Impact | User sees |
|---|---|---|---|---|
| P1 | **Fund lagging its category** (rating and peers specified in 6.8) | Fund's 3-year return is 3 or more points below the median of its AMFI category | Signal ("3Y 16.2% vs median 21.0%"), plus switching tax from T1 logic | List of higher-return funds in the same category, with "Past returns do not guarantee future returns" |
| P2 | **Direct plan costs less** | Regular plan held, a Direct plan of the same scheme exists | `value × (Regular expense ratio − Direct expense ratio)` per year | "Direct plan of X costs 1.07% less a year, about ₹617 now" |
| P3 | **Allocation off target** | Any of Equity, Debt, Gold, Crypto is 10 or more points from the target for the user's risk profile (real estate excluded) | Signal | "Equity is 33% of your investments, target 50% for a Balanced profile" with a direction, not a product |
| P4 | **One asset dominates** | Any single asset class (for example property) is over 40% of net worth, or one stock is over 15% of listed equity | Signal | "Real estate is 59% of your net worth. Hard to sell quickly" |
| P5 | **Fund overlap** (later) | Two equity funds share more than 50% of their top holdings | Signal | Needs monthly portfolio disclosures |
| P6 | **Idle low yield** (later) | Savings or FD yield below recent inflation | `balance × (benchmark − yield)` | Needs a benchmark rate source |

**As built (slice F):** Return by category ranks by **XIRR** by default (switch: XIRR, Return %, Gain), with #1, #2 numbers, categories with no annual return listed as "Not ranked", Gain never numbered, and a note when no category has enough history and Return % ranks instead. The **Spread within categories** card covers **listed stocks only** for now (largest stock and top five against the 15% and 60% marks, rupees to trim, flagged only with six or more stocks because with fewer the shares are large by construction); spread across fund categories arrives with fund data in slice G. No new database table.

**Phase 2 update:** P1 is now the fund rating and peer list in 6.8 A and B, P3 gains the switch card in 6.8 C, and P4 is extended by the Spread triggers in 6.8 D.

**On P1 peers:** the list uses the same AMFI category, shows 3-year return and the date the data is from, and never ranks "best". The tax cost of switching is shown first.

**Risk profile (decided: questionnaire).** Captured by five questions, about one minute, in `mockup/risk-profile.html`.

| # | Question | Answers (scored 1 to 4) |
|---|---|---|
| 1 | When will you need most of this money? | within 3 years · 3 to 5 · 5 to 10 · over 10 |
| 2 | If your investments fell 20% in a month, you would | sell everything · sell some · hold · invest more |
| 3 | Your income is | uncertain · stable with dependants · stable · stable with plenty left |
| 4 | Your experience with stocks and equity funds | none · under 2 years · 2 to 5 · over 5 |
| 5 | Emergency savings (6 months of expenses) | none · partly · yes · yes plus insurance |

Score out of 20: **up to 10 Conservative, 11 to 15 Balanced, 16 and above Aggressive.**

- **When asked:** the first time the user opens Analyser (skippable; skipping uses Balanced and shows a small "Set your risk profile" link on the Allocation card). Also available any time in Profile > Preferences, where "Retake" restarts the questions.
- **Stored:** the profile, the score, the date taken and the method, in `user_settings`. The user can override the target mix by hand; an override shows as "Custom".
- **As built (slice E):** one page, `/analyser/risk-profile`, with all five questions (radio buttons, no script needed), a result screen showing the score and reference mix, and "Skip for now" on first visit. The first time Analyser's Performance view opens with no saved profile, it redirects there once. The answer is stored in its own table, `risk_profiles` (`scripts/p1-risk.sql`), not in `user_settings`, so a missing table cannot break the rest of the app; if the table is missing nothing asks the user to answer. The Allocation card defaults to the saved profile; the Conservative/Balanced/Aggressive switch is a preview, and the card says which one is the user's own. Retake is on the card and in Profile > Preferences. **Not built:** the hand-edited "Custom" mix.
- **As built (follow-up): "Where do you invest?"** A checklist of Stocks/ETFs/equity funds, Debt, Gold and Crypto on the risk-profile page (at least one). The reference mix is the profile's mix limited to the ticked buckets and scaled to 100 (largest remainders get the extra points; for example Balanced with Crypto unticked is 53/31/16). A bucket left out has a target of 0, so holding 10% or more of it is still flagged. Stored in `risk_profiles.buckets` (`scripts/p1-risk-buckets.sql`; null means all). Also shown in Profile > Preferences.
- **As built (follow-up): Analyser readability.** Sub-tab, segment and dropdown changes keep the scroll position. Long descriptions sit behind an (i) button on each card, KPI and idea title. **Tax events** shows the top 5 for the year with a Gains/Losses toggle (Gains: most tax first; Losses: biggest loss first), with "Showing 5 of N" and the link to the full list in Gains.
- **Retake prompt:** none automatic in this release.
- **Preview:** the Performance tab lets the user try another profile without saving, as in the mock.
- **Educational framing:** the result screen says it is a way to compare the user's mix to a reference, not an assessment of suitability.

| Profile | Equity | Debt | Gold | Crypto |
|---|---|---|---|---|
| Conservative | 25% | 60% | 15% | 0% |
| Balanced | 50% | 30% | 15% | 5% |
| Aggressive | 70% | 15% | 10% | 5% |

### 6.5 Cost and data-quality ideas
| ID | Idea | Trigger | Impact |
|---|---|---|---|
| C1 | **Short-term sale taxed higher** | A short-term equity gain this FY | `gain × 7.5% × 1.04` extra versus holding past the long-term date |
| C2 | **Heavy fees** (later) | Fees over 2% of turnover or over 20% of gains in a quarter | Signal |
| D1 | **Stale manual value** | Manual value older than 90 days | Signal; action opens the Value update form |

### 6.6 Positioning and wording rules
- **Decision:** the Ideas are positioned and sold as **educational insights from the user's own records and public data, not personal recommendations**. This replaces the earlier legal gate.
- The wording follows from that and must be applied consistently in the product, the store listing and marketing: "ideas", "things to consider", "based on your records"; never "we recommend you buy or sell", "best", "guaranteed" or "must".
- Fund peer lists show facts (category, return, date) and the tax effect, not a ranking or a pick.
- Every Ideas screen carries: "Educational information, not investment advice. These are calculations and observations from your own records and public fund data. Past returns do not guarantee future returns. Check with a qualified professional before acting."
- **Caveat for the owner:** a label alone does not decide how a regulator sees a product; the substance of what is shown does. Once the app is sold, a short one-off review of the final wording by a qualified professional is cheap protection. This is a recommendation, not a blocker for building.

### 6.7 Evaluation
- Each rule is a pure function with unit tests, using the sample broker files in `pl_example/` and hand-worked cases (including the five in the mock).
- Idea totals on the screen must reconcile to the detail table (the sum of listed lots equals the headline amount).
- Track dismiss reasons ("not relevant", "already did", "disagree") to prune noisy rules.

---

### 6.8 Fund ratings, peers, mix switch and spread (phase 2, decided 2026-12-04)

**Slices:** **F** category ranking by XIRR and the Spread card (no new data); **G** fund data, ratings, the Funds segment and peer lists; **H** the Mix and Spread ideas. Mock: `mockup/analyser.html` (Performance, Funds, Ideas).

**A. Fund rating (rule P1 becomes this).**
- Group: the AMFI category from the scheme's NAV listing (for example "Equity Scheme - Mid Cap Fund"), **Direct Growth schemes only**, as the comparison set.
- Measure: the fund's own **3-year annualised return** from its NAV history (not the user's timing). A fund under 3 years old uses 1 year; under 1 year is **Too new**.
- Rating by rank among peers: **top 25% Excellent, next 25% Good, next 25% Average, bottom 25% Poor.** Fewer than 8 peers: **Not enough peers**.
- A Regular-plan holding is rated against the category's Direct funds (same AMFI category) and flagged "Regular plan". The Direct-versus-Regular saving idea (P2) is unchanged.
- Every card shows 1Y, 3Y and 5Y, the median for the category and the date of the data.

**B. Peers when the rating is Average or Poor.**
- Up to 3 funds in the same category, Direct Growth, with a higher 3-year return **and** at least 3 years of history, sorted by 3-year return. The list is a set of facts, not a ranking of "best" funds; no pick is highlighted.
- Each shows 1Y, 3Y, 5Y and the **tax to switch**: the real engine's tax change for a simulated full sale of the user's fund today (`taxChangeIfSold`), so the exemption left and losses are counted. Rebuying resets the cost price; the sheet says to check with a tax professional.
- Wording: "Past returns do not guarantee future returns." Educational, not advice (6.6).

**C. Switch category when the mix is off the reference (idea kind "Mix").**
- Trigger: Equity, Debt, Gold or Crypto is **10 or more points** from the reference for the user's profile and chosen buckets (6.4).
- Amount to move: the smaller of the total over-weight points and the total under-weight points, times the investments counted in the mix.
- The card says the direction ("Debt is 18 pts above, Equity is 14 pts below your Balanced reference"), first suggests **pointing new money at the under-weight category** (no selling, no tax), then lists the holdings in the over-weight category **cheapest to trim first**: at a loss first, then lowest tax; holdings that cannot be trimmed (PPF, locked in) or that cost a penalty (FD) say so.
- It names categories, not products. Fund comparisons are on the Funds segment.

**D. Diversify within a category (idea kind "Spread").** Five triggers, none needing paid data:

| Trigger | Condition | Output |
|---|---|---|
| One stock dominates | One stock above **15%** of listed stocks | "RELIANCE is 59% of your listed stocks"; amount to trim to reach 15% and the tax on that trim |
| Top-heavy stocks | Top 5 stocks above **60%** of listed stocks | Signal with the share |
| Same-category funds | **2 or more** equity funds in one AMFI category | "You hold 2 Flexi Cap Funds: likely overlap". Exact overlap needs each fund's monthly portfolio file, so the wording says "likely" |
| One risky fund type | Small cap or sectoral and thematic funds above **40%** of equity funds | Signal with the share |
| One debt issuer | A single issuer above **40%** of debt | Signal with the share (bonds and FDs by issuer) |

**E. Data and refresh.** Fund history comes from the free mfapi.in service already used for the benchmark. It is fetched and kept in our database **only for the AMFI categories the user holds**, refreshed by the daily job and by an "Update fund data" button (minimum 5 minutes between runs), with a small number of calls at a time and a time limit per run so a first fill may take a few days. If the data cannot be fetched, ratings show **Data not available**; nothing is guessed. Tables in 7.3.

**As built (slice H):** three new idea kinds in the Ideas tab, using the same card with a **Signal** line in place of "Estimated saving" (no rupee saving, so they do not add to the savings total; the header says "plus N to look at"): **Fund** (one per fund rated Average or Poor that has peers, with the peers and the tax to switch), **Mix** (switch category: direction, amount to move, holdings cheapest to trim, the key is the profile so a retake starts fresh) and **Spread** (one stock above 15%, top five above 60%, two or more funds in one AMFI category, small cap and sector funds above 40% of equity funds). Tax figures come from the real engine; a partial sale is modelled by scaling the quantity sold. Done, Snooze and Dismiss work as for tax ideas. **Differences from the plan:** the stock marks flag only with 7 stocks (one stock) or 9 (top five), because even 6 equal stocks are 16.7% each and 7 equal stocks put 71% in the top five; the **single debt issuer** trigger is not built because issuers are not recorded. Fund-category triggers need fund data and show once the Funds tab has data.

**F. Not in this phase:** true stock-level overlap between funds (needs portfolio disclosures), expense-ratio savings in rupees (needs expense ratios), and ratings for gold and international funds where the AMFI category is too thin (they show Not enough peers).


## 7. Data and calculations

### 7.1 Price and NAV data (decision: free sources, Kite only for connected users)
| Asset | Source | Cadence | Notes |
|---|---|---|---|
| Mutual funds | AMFI NAV file (and an AMFI-based API for history); join by scheme code or ISIN | Daily, evening | Free. Category and plan type from AMFI scheme master |
| Stocks and ETFs | Official end-of-day files (NSE and BSE bhavcopy) | Daily, after close | Close price only, labelled "Close, 27 Oct". Delayed by design; no live quotes |
| Connected Zerodha users | Kite last price | On sync | Only that user's own holdings; never shared or stored for others |
| FD, RD, bonds without prices, gold, property, PPF | Manual value | User-entered | Dated, stale after 90 days |
| Benchmarks | Daily NAV history of one Direct Growth index fund per benchmark (UTI Nifty 50, Motilal Oswal Nifty 500, Midcap 150 and Smallcap 250, HDFC BSE Sensex), from the free mfapi.in service, kept six hours | On view | Nifty 50 and Sensex go back to 2013; the Motilal Oswal funds start 11 Sep 2019 |

Paid vendors were researched as an alternative (Kite Connect is ₹500 a month per app; other vendors do not publish prices and generally license data for one user's own use, with a separate exchange licence for redistribution). Not adopted for v1. Revisit if free feeds prove unreliable.

**Refresh cadence (decided):** once a day. The AMFI file is published in the evening, so one scheduled job runs after it and after the exchange files are available. No intraday refresh in this release.

**Licensing (decided approach):** use only official published end-of-day files, show them as close prices to the user for their own holdings, and do not offer a price lookup for securities the user does not hold. Before charging users, re-read the current NSE and BSE data terms for this use. Kite prices are never shown beyond the connected user's own account.

**Failure handling:** if a price is missing, the holding shows "—", is left out of value totals, and is counted in a banner ("1 holding has no price"). Never use a stale price silently: prices older than 3 trading days get an amber "price may be old" mark.

### 7.2 Calculation definitions
| Measure | Definition |
|---|---|
| Value | quantity (after splits and bonus) × latest price; manual value for unpriced assets |
| Unrealised P/L | Value − remaining cost of open lots (FIFO, same as sales) |
| Return % | Unrealised P/L ÷ remaining cost |
| Day change | Value − Value ÷ (1 + today's % move) |
| XIRR | Rate r where Σ cashflow_i ÷ (1+r)^((date_i − date_0)/365) = 0. Outflows are buys (including fees), inflows are sales, dividends and interest, and the final inflow is the current value. Solved numerically; if it does not converge, show "—" |
| Category XIRR | Same formula on the cash flows of that category |
| Portfolio XIRR | All cash flows excluding real estate |
| Benchmark return | The same cash flows as your own, each invested in or sold from the index fund at that day's NAV; the end value is the units still held at today's NAV; then XIRR. Shown only when the fund's history covers the first flow and there are at least 90 days |
| Fees % of turnover | Fees ÷ (buy value + sell value) |
| Expense-ratio drag | Value × (Regular − Direct expense ratio) |
| Net worth | Σ Value across all holdings, including real estate |
| Exemption left | ₹1,25,000 − long-term equity gain realised this FY (floored at 0) |

All rounding and display follow `PRD.md` section 5.3 (calculate in full precision, round only for display).

### 7.3 New data (schema via `drizzle-kit push`, as today)
| Table | Key columns |
|---|---|
| `prices` | isin or scheme code, date, price, source |
| `fund_meta` | scheme code, category, plan type (Direct or Regular), expense ratio, benchmark |
| `fund_info` (phase 2) | scheme code, ISIN, name, AMFI category, plan (Direct or Regular), option (Growth or IDCW), updated |
| `fund_returns` (phase 2) | scheme code, as-of date, 1Y, 3Y and 5Y annualised return, first NAV date; only categories the user holds |
| `manual_values` | assetId, value, asOf (history, not overwritten) |
| `user_profile` additions (in `user_settings`) | riskProfile, targetEquity, targetDebt, targetGold, targetCrypto |
| `insights` | userId, ruleId, key (for example holding or lot), status (new, snoozed, dismissed, done), snoozedUntil, estimatedImpact, shownAt |
| `maturity events` | stored as `misc_entries` or a new event type; interest portion kept separately for tax |

Existing tables (`assets`, `buy_lots`, `sales`, `sale_allocations`, `corporate_actions`, `misc_entries`) are unchanged. ISIN on `assets` is the join key; holdings without an ISIN or scheme code fall back to manual value until the user links them.

### 7.4 Reuse in the codebase
| Need | Existing code |
|---|---|
| Lot matching, remaining cost | `src/domain/fifo.ts`, `gains.ts` |
| Tax rates and holding periods | `src/domain/taxRules.ts` (extend with "date lot becomes long-term") |
| Splits and bonus adjusted quantity | `src/domain/corporateActions.ts` |
| Mix and donut | `src/features/dashboard/mix.ts`, `MixDonut.tsx` |
| Filters, segments, amount hiding | `FilterBar`, `SegmentLinks`, `Amount` components |
| Activity feed | `src/features/activity/feed.ts` |
| Kite sync | `src/features/kite/*` |

New pure modules: `src/domain/xirr.ts`, `unrealised.ts`, `harvest.ts`, `src/domain/ideas/*.ts` (one file per rule), each with a test file beside it.

---

## 8. Tax rules used (verify against `taxRules.ts` before build)

### 8.1 Rates in force for this release
| Asset | Short-term | Long-term | Long-term after |
|---|---|---|---|
| Listed equity, equity funds | 20% | 12.5% above ₹1.25L a year | 12 months |
| Gold ETFs, other listed units | slab rate | 12.5%, no exemption | 12 months |
| Physical gold, property, unlisted | slab rate | 12.5%, no indexation | 24 months |
| Crypto (VDA) | flat 30%, no loss set-off | n/a | n/a |
| Debt funds bought after 1 Apr 2023 | slab | slab | n/a |
| FD, RD, savings interest, dividends | slab | n/a | n/a |

Plus 4% cess on tax. Long-term applies only when held **more than** the period (confirmed in `taxRules.ts`), and other assets default to 24 months. Listed bonds follow 12 months at 12.5%; unlisted bonds are always slab rate. Rates changed on 23 Jul 2024 (equity from 15% and 10% to 20% and 12.5%); the rule file already dates this.

### 8.2 Assumptions for the user's slab rate
Taken from Tax settings. If not set, the app uses 30% and says so on the Tax tab, with a link to set it.

### 8.3 Sovereign Gold Bonds and gold ETFs (checked against `taxRules.ts`)
SGB: 12 months, 12.5% long-term, slab short-term; the sale form has a "redeemed with RBI" tick that makes maturity redemption tax-free. Gold ETF: 12 months, 12.5% long-term, slab short-term, **no** equity exemption. Both match this PRD and the mock.

### 8.4 Not modelled (stated in the UI)
Surcharge, indexation for pre-July-2024 property and unlisted assets, carry-forward of past losses into the current year, set-off of business losses, advance-tax interest. The Tax tab caption reads: "Includes 4% cess. Surcharge, indexation and loss carry-forward are not modelled."

---

## 9. Design standards

Built on the existing tokens in `src/app/globals.css` and `PRD.md` section 6.8. Groww's clean card style is the reference; the green accent and the 12px type floor stay.

- **Cards:** white on light grey, one clear action each, generous spacing; hero card has a faint green wash.
- **Numbers:** large, tabular figures. Gains green, losses red, **red only for loss and tax owed**. Never colour alone: gain and loss also carry a sign (+ or −).
- **Charts:** simple bars and a donut; one colour family; sparkline without axes. Bars for percentages are scaled to the largest value on screen.
- **Mobile first:** cards, not wide tables; bottom sheets for filters, add menu, profile and idea plans; 44px touch targets; chips scroll sideways.
- **Idea cards:** icon colour by type (green tax or gain, amber timing or risk, red underperformance).
- **Dark mode:** every screen verified in both; no hard-coded colours.
- **Privacy default:** amounts blurred on load; sheets inherit it.
- **Empty states:** every block has one ("No holdings match these filters", "Nothing here right now. We recheck when prices or your holdings change").
- **Accessibility:** contrast AA in both themes; icon-only buttons have labels (eye, theme, profile, close).

---

## 10. Risks and open dependencies

| Risk | Impact | Mitigation |
|---|---|---|
| Ideas read as investment advice | Regulatory | Educational positioning and wording rules (6.6); optional one-off professional review of final wording before charging |
| Exchange price display terms | Cannot show stock prices to all users | Official end-of-day files only, close prices for own holdings; re-check terms before charging (7.1) |
| Wrong or stale prices | Loss of trust | Source and time on every screen; stale marks; missing-price handling (7.1) |
| Tax rules change in the Budget | Wrong estimates | Single dated rule file; release note and banner when rules change |
| Holdings without ISIN or scheme code | No price | Link-to-security step; manual value fallback |
| Free data feeds change or break | Gaps | Cache last good price; monitoring alert; vendor option kept open |
| XIRR not meaningful for short histories | Misleading large numbers | Show "—" under 3 months of history and label short periods |
| Users act on a T1 harvest and get a surprise cost | Complaints | Costs listed in the plan sheet; the estimate says "future tax saved", not "profit" |
| mfapi.in is slow, rate-limited or changes (phase 2) | Ratings and peers missing | Cache in our database, small number of calls at a time, time limit per run, "Data not available" instead of a guess; alternative free feed kept open |
| Ratings or peer lists read as a recommendation (phase 2) | Regulatory | Peers are facts in the same category with no "best" label, the switch tax shown first, disclaimer always visible, covered by the optional wording review (open item 1) |

---

## 11. Rollout and analytics

**Rollout:** P0 behind a flag to the owner; P1 to a small group; P2 after legal sign-off. Existing users keep working data. First open of Analyser asks for risk profile (skippable, default Balanced).

**Events:** `analyser_opened` (segment), `idea_viewed` (id, type, impact), `idea_opened`, `idea_done`, `idea_snoozed`, `idea_dismissed` (reason), `metric_toggled` (Return %, XIRR, ₹ Gain), `risk_profile_set` (score, profile, skipped or taken), `risk_profile_retaken`, `benchmark_changed`, `price_missing_shown`, `eye_toggled`, `theme_toggled`, `value_updated`. No amounts or names are sent; only ids, types and bucketed impact.

---

## 12. Decisions and open questions

**Decided (2026-12-01)**
1. Market data: AMFI NAV plus official end-of-day stock files; Kite only for connected users. Refresh **daily**.
2. Pricing and paywall: out of scope for this PRD.
3. Navigation: Home, Holdings, + Add, Analyser, Activity; Gains retired; profile menu and settings unchanged; theme and eye controls as in 4.3.
4. Performance by category: Return % and XIRR against invested amount, ₹ gain as a secondary view.
5. Amounts hidden by default, not remembered across refresh.
6. Positioning: educational insights, not personal recommendations (6.6). Idea rules and wording may be tuned by the team.
7. Benchmark: dropdown, default Nifty 50 (5.3.1).
8. Default target mixes: accepted as in 6.4.
9. Alerts: in-app only for now; push and email later (section 1.3).
10. Real estate: excluded from XIRR and allocation as designed; no extra growth view now.
11. Loss carry-forward: future plan (needs past-year data).
12. Stock price licensing: official end-of-day files, close prices for own holdings (7.1).
13. Tax rules table (section 8) checked against `taxRules.ts`; matches except the "more than N months" timing note.
14. Risk profile: **five-question questionnaire** (6.4), not a simple pick.
15. Category ranking uses **XIRR** (5.3.1), with Return % and ₹ Gain as views; ₹ Gain never ranks.
16. Fund rating: rank of 3-year return among Direct Growth funds in the same AMFI category, quartiles to Excellent, Good, Average, Poor (6.8). "Stale" in the request was read as Average.
17. Peer and fund data: free mfapi.in, kept in our database for the categories the user holds (6.8 E).
18. Phase 2 is built in slices F (ranking and Spread card), G (fund data, ratings, peers), H (Mix and Spread ideas), after PRD and mock review.

**Open**
1. **Wording review:** optional one-off professional review before charging (6.6).
2. **Exchange terms:** re-read NSE and BSE end-of-day data terms before charging users (7.1).
