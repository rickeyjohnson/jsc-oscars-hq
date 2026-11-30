# Markets (play-money predictions) Design

Mock: `client/src/dev/MarketsMock.tsx`, route `/dev/markets` (dev only). Ceremony: Fri Dec 4 2026 3:00 PM ET.

## Intent
Friends asked for "Kalshi for Oscar categories". Members predict who wins a category with play credits, see a live price chart, and a leaderboard ranks them after results release. Play money only. Nothing is cashed out and the app never handles cash.

## Goals
- Per-category markets, created by picking a current ballot category from a dropdown (outcomes are its real nominees, including groups and non-members like "orange banana"): buy and sell shares in nominees (fractional shares), price = chance of winning, price chart over time.
- Everyone starts with 100 credits. Leaderboard by balance at settlement.
- Trading unlocks for a member after they submit their ballot (`ballot_submissions`).
- Any member can add a category (3 nominees they pick from that ballot category) and add another nominee of that category later (starts at 3%). Starting odds are seeded from past win rates (50% even split, 50% all-time win rate; groups average their members; non-members use the league average).
- Trading closes before the ceremony, tied to the season's `ceremony_at` and `results_released_at`.
- Committee can trade only while ballots are open; view only once ballots close.

## Non-goals / anti-goals
- No real money, payments or payouts. No cash-out copy anywhere.
- No client-side price math that the server trusts (leaderboard must not be cheatable).
- Phase 1 excludes over/unders (see Phase 2). Nothing is paid out until results are released.

## Approaches (picked: A)
- **A. Postgres functions (picked).** LMSR market maker in plpgsql; clients read tables via RLS and write only through SECURITY DEFINER functions. Atomic (row lock per market), same pattern as `is_committee()` / `ballot_is_open()`, no new service. A TypeScript copy of the math drives the trade preview and is tested to match.
- B. Edge function (TS math). Shares code with client but adds a deploy, latency, and service-role writes.
- C. Client math + direct inserts. Cheatable. Rejected.
- D. Pooled bets. No selling, no live price. Rejected.

## Design
**Math.** Logarithmic market maker: cost(q) = L * ln(sum(exp(q_i / L))), price_i = exp(q_i/L) / sum(...). Liquidity L = 40 (our pick, tunable). A share pays 1 credit (100c) if it wins. Buy: spend credits, receive shares found by bisection/closed form. Sell: credits back = cost(q) - cost(q - shares). New person added at 3% (q set so price = 0.03). New category starts at even odds (1/3 each).

**Tables (new).** `market_accounts(user_id, balance)`, `markets(id, season_id, title, created_by, status)`, `market_outcomes(market_id, member_id, q)`, `market_trades(id, market_id, outcome_id, user_id, shares, credits, price_after, created_at)` (feeds the chart), `market_positions(user_id, outcome_id, shares)`. RLS: read-only for signed-in members; no direct writes.

**Functions.** `market_trade(outcome, side, credits_or_shares)`, `market_add_category(title, member_ids[3])`, `market_add_outcome(market, member_id)`, `market_settle(market, winner_member_id)` (committee), `market_leaderboard(season)`. Each trade function checks: user submitted their ballot, trading not closed (`ceremony_at`, `results_released_at`), sufficient balance/shares; committee blocked after the season's ballots close.

**Settlement.** Markets are tied to a ballot category, so `results.winner_nominee_id` settles them automatically when results release (a committee button retries). A category with no single winner refunds each position's cost. Winning shares pay 1 credit each; losers pay 0.

**UI.** Markets page with tabs Categories / Leaderboard (Over/under tab in Phase 2). Trade panel inline per nominee, "Add a category" bottom button, "Someone's missing?" row, FAQ explaining chances, partial shares, selling and adding people.

## Phase 2 (only if time allows before Dec 4)
Over/under lines on things you can vote for (a nominee's vote share, a category's vote count, a member's wins), made from a bottom "Make a line" button; they settle from results/votes/stats data.

## Constraints
- Dec 4 deadline; Phase 1 first. User runs all SQL; I write migration files only.
- Real `past_stats` should seed starting chances later; Phase 1 uses even odds.

## My calls (override if wrong)
- L = 40; new person at 3%; categories start with exactly 3 people.
- Markets link to real ballot categories (user's call), so settlement is automatic.
- Even-odds start dropped: seeded from past win rates now.
- Anyone can add categories and people (user said yes); the committee can remove a wrongly added one before trading starts there.
