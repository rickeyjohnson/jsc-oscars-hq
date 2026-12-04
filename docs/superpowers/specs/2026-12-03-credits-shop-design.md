# Credits and Shop Design

Ceremony: Fri Dec 4 2026 3:00 PM ET. Today: Dec 3. The fall ballot closed Dec 2.

## Intent
Credits only exist in Markets today (100 each, play money). Give them meaning: earn a little from the Labs games, spend them in a shop of 10 items. Credits stay play money. Nothing is cashed out.

## Goals
- Earn credits from higher or lower streaks and slot jackpots, not too much.
- A shop with exactly these 10 items (prices are final unless marked "my call"):

| Item | Price | Available | What it does | Committee approves |
|---|---|---|---|---|
| Larry refill | 15 | always | More Ask Larry questions today | no |
| Avatar ring | 25 | always | Colored or gold ring around your avatar everywhere it shows | no |
| Name flair | 40 | always | A short title next to your name (picked from a fixed list, or typed) | typed titles only |
| Victory lap | 45 | after reveal | Home banner celebrating one of your wins for a day | no |
| Hot take poll | 50 | after reveal | A yes/no question about the results, on Home for a day | yes |
| Asterisk | 60 | after reveal | A footnote on a result, like "Winner*: *rigged" | yes |
| Acceptance speech ticket | 80 (my call) | after reveal | A wallet-style ticket in the app. Show it to the committee on ceremony night for speech time. Works once. | committee marks it redeemed |
| Name an award + pick the winner | 250 | after reveal | A one-off award you name and give to a member or nominee, on the reveal page | yes |
| MYOC auto acceptance | 300 (my call) | next season | Your category idea is accepted without a committee review. One per season. | no (committee can still edit or remove it later) |
| Extra vote | 500 | next season | Your vote counts double in one category of your pick. One per season. | no |

- Markets rank by lifetime market profit, not balance, so shopping never lowers a rank.

## Non-goals / anti-goals
- No real money, ever. No cash-out copy.
- Credits can't be minted by the browser. Every payout and purchase is decided by the server.
- No item changes a result that is already revealed (asterisk and awards add notes, they never change winners).
- Not built before the ceremony: the two next-season items.

## Earning
- Higher or lower: a streak of 3 pays +1, then +1 more for every 3 more (my call: this is quicker than the +1 per 5 I first suggested, so cheap items take a day or two).
- Slots: a jackpot pays +2. A pair or a miss pays nothing.
- Daily cap: 20 credits a day from games in total (my call).
- Slot spins are rolled by the server. Higher or lower runs on public stats in the browser, so the server can't replay the answer. It bounds it instead: the daily cap plus a minimum time between rounds. A determined cheater can reach the cap and no further. That is the accepted risk.
- Markets stay the main way to get rich.

## Approaches (picked: A)
- **A. Postgres functions (picked).** A credit ledger plus SECURITY DEFINER functions, the same pattern as Markets. Clients read through RLS and write only through functions. Atomic, auditable, no new service.
- B. The browser reports wins. Cheatable. Rejected.
- C. Edge function. Same safety as A, adds a deploy and latency. Rejected.

## Design
**Tables (new).**
- `credit_ledger(id, user_id, delta, kind, ref, created_at)`: every change to a balance, for audit. The balance stays in `market_accounts.balance`.
- `shop_items(id, name, price, available_from, needs_approval, per_season_limit)`: prices live in the database so they can be tuned.
- `shop_purchases(id, user_id, item_id, season_id, status, payload jsonb, created_at)`; status is `active`, `pending`, `approved`, `rejected`, `redeemed` or `used`. Rejecting a pending purchase refunds it.
- Per-item effects (ring color, flair text, banners, polls, asterisks, awards) live in `payload` or small tables the builder chooses. A poll has votes.

**Functions.** `game_earn(kind, value)` (cap, minimum gap), `slot_spin()` (server-rolled), `shop_buy(item, payload)` (checks balance, availability window, per-season limit, row lock), `shop_review(purchase, approve)` (committee), `shop_redeem(purchase)` (committee, for tickets), `credit_gift` is not in scope.

**Rules.** A purchase fails when the balance is too low, the item isn't available yet, or the limit is reached. After-reveal items open when `results_released_at` is set. Next-season items are sold but only take effect on the next season's ballot.

**Effects that touch other parts.**
- Larry refill: raise today's allowance in the chat quota the same way a normal day would.
- Avatar ring and name flair: read wherever avatars and names show, falling back to nothing.
- Extra vote: the tally counts that voter's vote in the chosen category twice. Needs a change in how results are computed, tested against ties.
- MYOC auto acceptance: the idea skips the review queue and lands as an accepted category.

**UI.** A Shop row under Labs (or Profile), a balance line, the item list with price and a Buy button, "pending approval" and "redeemed" states, and a committee queue for items that need approval. Tickets show in the buyer's Profile as a wallet-style card. The mock goes in the dev gallery with real components on desktop and phone frames.

## Phases
1. Ledger, earning, shop shell, Larry refill, avatar ring, name flair.
2. After-reveal items: victory lap, hot take poll, asterisk, acceptance speech ticket, name an award + pick the winner.
3. Next season (after the reveal): MYOC auto acceptance and extra vote.

## Constraints
- The user runs all SQL; I write migration files only.
- Reuse the Markets balance and leaderboard; Markets will rank by lifetime profit (needs a field or a ledger sum).
- Committee-approved items get a simple queue; no new roles.

## My calls (override if wrong)
- Earning rate and cap above (3 per +1, 20 a day, +2 per jackpot).
- Prices for the speech ticket (80) and MYOC auto acceptance (300).
- Flair is chosen from a fixed list for free; typed titles need approval.
- The server bounds higher or lower instead of replaying it.
- Extra vote and MYOC auto acceptance wait until after the reveal.
