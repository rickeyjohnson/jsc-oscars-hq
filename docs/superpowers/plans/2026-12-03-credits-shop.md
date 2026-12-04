# Credits and Shop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Markets credits meaning: earn a little from Labs games, spend them in a shop of 10 items.

**Architecture:** A credit ledger plus SECURITY DEFINER Postgres functions (the Markets pattern). Clients read tables through RLS and write only through functions. The balance stays in `market_accounts.balance`; every change is also a `credit_ledger` row. Items are rows in `shop_items`; each purchase is a `shop_purchases` row; items that need a person's call wait as `pending` for the committee.

**Tech Stack:** Supabase Postgres (plpgsql, RLS, pgTAP-style tests in `supabase/tests/database`), React + TypeScript + Tailwind tokens, vitest (jsdom needs `// @vitest-environment jsdom`, fireEvent, no user-event).

**Spec:** `docs/superpowers/specs/2026-12-03-credits-shop-design.md`

## Global Constraints
- The user runs all SQL; write migration files only, never apply them. Read-only SQL checks through MCP are fine.
- Play money only. No cash-out copy anywhere.
- Credits can't be minted by the browser: every payout and purchase is decided by a server function.
- Prices (final): Larry refill 15, Avatar ring 25, Name flair 40, Victory lap 45, Hot take poll 50, Asterisk 60, Acceptance speech ticket 80, Name an award + pick the winner 250, MYOC auto acceptance 300, Extra vote 500.
- Earning: higher or lower pays +1 per 3 of the streak (3 pays 1, 6 pays 2, ...); a slot jackpot pays +2; a pair or miss pays 0; 20 credits a day cap from games (America/New_York day, as `chat_take_quota`); a minimum 2 seconds between higher/lower claims.
- After-reveal items are sold only when the current season's `results_released_at` is set. MYOC auto acceptance and Extra vote are sold after the reveal and take effect on the next season's ballot.
- Markets rank by lifetime market profit = `balance - 100 - sum(ledger.delta)`, so shopping and game earnings never change a rank.
- Items never change a revealed result: asterisks and awards add notes only.
- Mocks use the app's real components, shown on desktop and phone frames, in `client/src/dev`, with a `/dev/...` route.
- Tokens only: no hard-coded colors, no viewport units (`min-h-dvh`), `font-display` only with title sizes, type scale not `text-[10px]`.
- Committee actions are `is_committee()`-checked in SQL. Assembly members have no committee privileges.
- Check with `npx tsc -b` (matches Vercel). Five unrelated tests fail on this machine today (exportCsv x2, time, countdown, delete-ballot) and many `localStorage`-based ones fail under Node 26; compare against a stash baseline.
- No attribution lines in commit messages. Commit and push only when told.

## Review Focus
- Two buys at the same moment with a balance for one: only one succeeds (row lock), the balance never goes below 0.
- A rejected pending purchase refunds the full price, once, even if rejected twice.
- Game earning past the daily cap pays the remaining room only, then 0, and never negative.
- Buying an after-reveal item before release, or a once-per-season item twice, fails with a clear message.
- A signed-out or non-member caller can't earn, buy or review; a non-committee member can't review or redeem.

---

### Task 1: Shop tables, seed items and purchase functions

**Files:**
- Create: `supabase/migrations/20261203000100_shop_core.sql`
- Test: `supabase/tests/database/17_shop_core.test.sql`

**Interfaces:**
- Produces tables: `credit_ledger(id uuid pk, user_id uuid, delta numeric(14,4), kind text, ref uuid null, created_at timestamptz)`; `shop_items(id text pk, name text, price numeric, available_from text check in ('always','after_reveal','next_season'), needs_approval boolean, per_season_limit int null, active boolean)`; `shop_purchases(id uuid pk, user_id uuid, item_id text, season_id uuid, status text check in ('active','pending','approved','rejected','redeemed','used'), payload jsonb, price numeric, created_at timestamptz, reviewed_by uuid null)`. RLS: signed-in members read `shop_items`; each member reads own `credit_ledger` and own `shop_purchases`; committee reads all `shop_purchases`; no direct writes.
- Produces functions (security definer, `set search_path = ''`, revoke from public/anon, grant to authenticated): `shop_buy(p_item text, p_payload jsonb) returns uuid`; `shop_review(p_purchase uuid, p_approve boolean) returns void` (committee); `shop_redeem(p_purchase uuid) returns void` (committee, tickets only); helper `shop_season() returns uuid` (current season).
- Seed rows in `shop_items` for the 10 items with `available_from` per the spec (larry_refill, avatar_ring, name_flair: always; victory_lap, hot_take, asterisk, speech_ticket, name_award: after_reveal; myoc_auto, extra_vote: next_season) and `needs_approval` true for hot_take, asterisk, name_award (and name_flair when `payload.custom` is true, decided inside `shop_buy`); `per_season_limit` 1 for myoc_auto, extra_vote, name_award.

- [ ] **Step 1: Write the failing SQL test** `17_shop_core.test.sql` in the existing rollback TAP style (see `15_markets.test.sql`). Cases: buying with enough credits deducts the price and writes a negative `credit_ledger` row; too few credits raises and changes nothing; an after-reveal item before `results_released_at` raises; a second once-per-season buy raises; a `needs_approval` buy lands as `pending` and `shop_review(..., false)` refunds the price once and a second reject is a no-op; `shop_review` by a non-committee raises; two sequential buys at a balance for one: the second raises and the balance is 0, not negative; `shop_redeem` marks a ticket `redeemed` and a second call raises.
- [ ] **Step 2: Write the migration.** Lock the buyer's `market_accounts` row (`for update`) inside `shop_buy`; create the account row if missing (100 credits, as Markets does). Item checks in this order: active, availability window, per-season limit, balance. Statuses: auto items `active`, approval items `pending`, tickets `active` until redeemed. Spend writes `kind='shop_buy'`; reject writes `kind='shop_refund'`.
- [ ] **Step 3: Hand the two files to the user to run in order** (migration, then test) and report what the test prints. Expected: every test `ok`.
- [ ] **Step 4: Commit** (when told): `git add supabase && git commit -m "Shop: ledger, items, purchases"`.

### Task 2: Earning and the lifetime-profit leaderboard

**Files:**
- Create: `supabase/migrations/20261203000200_shop_earning.sql`
- Test: `supabase/tests/database/18_shop_earning.test.sql`

**Interfaces:**
- Consumes: `credit_ledger`, `market_accounts` (Task 1).
- Produces: `game_earn(p_kind text, p_value int) returns jsonb` where `p_kind` is `'higher_lower'` and `p_value` is the streak reached; returns `{ paid numeric, today numeric, cap numeric }`. Pays +1 only when `p_value` is a positive multiple of 3 and at least 2 seconds have passed since the member's last `higher_lower` ledger row (the server doesn't track runs; the cap and the gap bound it). `slot_spin(p_faces int) returns jsonb` rolls three face indexes and the outcome on the server with the existing odds (`JACKPOT_ODDS` 0.08, `PAIR_ODDS` from `client/src/lib/labs/slots.ts`) and pays +2 on a jackpot; returns `{ faces int[3], outcome text, paid numeric }`. Both stop at the daily cap of 20 (sum of today's `kind in ('higher_lower','slots')` ledger rows) and pay only the remaining room. `market_leaderboard(p_season)` replaced to return `profit` = `balance - 100 - coalesce(sum(delta),0)` and order by it; keep the `balance` column.

- [ ] **Step 1: Write the failing SQL test.** Cases: a streak of 3 pays 1, a streak of 4 pays 0; a second claim inside 2 seconds pays 0; the cap pays the remaining room (seed 19 earned today, a +2 jackpot pays 1), and then 0; `slot_spin` returns three indexes in range and a paid amount of 0 or 2; the leaderboard `profit` ignores a shop purchase and a game earning but moves with a market win.
- [ ] **Step 2: Write the migration** with the advisory-lock pattern from `chat_take_quota` so two calls at the cap can't both pay. `slot_spin` must not trust the caller: faces are chosen server-side.
- [ ] **Step 3: Hand to the user to run; read the output.** Expected: every test `ok`.
- [ ] **Step 4: Commit** (when told): `Shop: earning and profit leaderboard`.

### Task 3: Larry refill in the chat quota

**Files:**
- Create: `supabase/migrations/20261203000300_larry_refill.sql`
- Test: `supabase/tests/database/19_larry_refill.test.sql`

**Interfaces:**
- Consumes: `shop_purchases` rows with `item_id = 'larry_refill'` (Task 1).
- Produces: `chat_take_quota(p_user_cap int, p_global_cap int)` replaced (same signature and JSON shape) so today's cap for the signed-in member is `p_user_cap + 10 * (number of their larry_refill purchases made today, America/New_York)`; the global cap is unchanged.

- [ ] **Step 1: Write the failing test** extending the style of `14_chat_quota.test.sql`: with cap 2 and no refill the third call returns `ok=false`; after one `larry_refill` purchase dated today the third call is `ok` and `left` is 9; a refill bought yesterday adds nothing.
- [ ] **Step 2: Write the migration** (`create or replace` the function with the extra count).
- [ ] **Step 3: Hand to the user to run.** Expected: all `ok`, and `14_chat_quota.test.sql` still passes.
- [ ] **Step 4: Commit** (when told): `Larry refill raises today's allowance`.

### Task 4: Shop client logic (pure)

**Files:**
- Create: `client/src/lib/shop/catalog.ts`, `client/src/lib/shop/earning.ts`
- Test: `client/src/lib/shop/catalog.test.ts`, `client/src/lib/shop/earning.test.ts`

**Interfaces:**
- Produces in `catalog.ts`: `type ShopItemId = "larry_refill" | "avatar_ring" | "name_flair" | "victory_lap" | "hot_take" | "asterisk" | "speech_ticket" | "name_award" | "myoc_auto" | "extra_vote"`; `type ShopItem = { id: ShopItemId; name: string; price: number; availableFrom: "always" | "after_reveal" | "next_season"; needsApproval: boolean; blurb: string }`; `SHOP: ShopItem[]` (the 10 items, spec order and prices); `itemStatus(item: ShopItem, ctx: { released: boolean; balance: number; ownedThisSeason: number; limit: number | null }): "buy" | "locked_until_reveal" | "next_season" | "too_poor" | "limit_reached"`.
- Produces in `earning.ts`: `creditsForStreak(streak: number): number` (1 when the streak is a positive multiple of 3, else 0); `DAILY_CAP = 20`; `describeEarning(): string` (short copy for the Shop).

- [ ] **Step 1: Write failing tests.** `catalog.test.ts`: `SHOP` has 10 items with the exact prices in Global Constraints; `itemStatus` returns each of the five results (a released flag false and an after-reveal item gives `locked_until_reveal`; balance below price gives `too_poor`; `next_season` items are `next_season` even when released). `earning.test.ts`: `creditsForStreak(3)` is 1, `(4)` 0, `(6)` 1, `(0)` 0, `DAILY_CAP` is 20.
- [ ] **Step 2: Run to confirm they fail.** Run: `cd client && npx vitest run src/lib/shop`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** the two files to satisfy the tests.
- [ ] **Step 4: Run again.** Expected: PASS. Then `npx tsc -b`; expected: clean.
- [ ] **Step 5: Commit** (when told): `Shop catalog and earning logic`.

### Task 5: Shop API

**Files:**
- Create: `client/src/api/shop.ts`
- Test: `client/src/api/shop.test.ts`

**Interfaces:**
- Consumes: Task 1 and 2 functions; `ShopItemId` (Task 4).
- Produces: `fetchShop(): Promise<{ balance: number; purchases: PurchaseView[] }>`; `buy(item: ShopItemId, payload?: Record<string, unknown>): Promise<string>`; `reviewPurchase(id: string, approve: boolean): Promise<void>`; `redeemTicket(id: string): Promise<void>`; `earnHigherLower(streak: number): Promise<{ paid: number }>`; `spinSlots(): Promise<{ faces: [number, number, number]; outcome: "jackpot" | "pair" | "miss"; paid: number }>`; `fetchPendingPurchases(): Promise<PurchaseView[]>` (committee); `friendlyShopError(e: unknown): string` (maps "not enough credits", "not available yet", "limit reached", "committee only" to plain copy). `type PurchaseView = { id: string; itemId: ShopItemId; status: "active" | "pending" | "approved" | "rejected" | "redeemed" | "used"; payload: Record<string, unknown>; price: number; createdAt: string; userId: string }`.

- [ ] **Step 1: Write failing tests** with a mocked supabase client (follow `api/markets.test.ts`): `buy` calls `rpc("shop_buy", { p_item, p_payload })`; `friendlyShopError` maps each database message to its copy and falls back to a generic line; `spinSlots` maps the rpc row to the typed result.
- [ ] **Step 2: Run:** `npx vitest run src/api/shop`. Expected: FAIL.
- [ ] **Step 3: Implement** the module over `supabase.rpc` and RLS reads.
- [ ] **Step 4: Run again.** Expected: PASS; `npx tsc -b` clean.
- [ ] **Step 5: Commit** (when told): `Shop API`.

### Task 6: Shop page, dev mock and Profile row

**Files:**
- Create: `client/src/pages/ShopPage.tsx`, `client/src/dev/ShopMock.tsx`
- Modify: `client/src/pages/ProfilePage.tsx` (a Shop row in Labs), `client/src/App.tsx` (routes `/app/profile/labs/shop` and dev `/dev/shop`)
- Test: `client/src/pages/ShopPage.test.tsx`

**Interfaces:**
- Consumes: `SHOP`, `itemStatus` (Task 4); `fetchShop`, `buy`, `friendlyShopError` (Task 5).
- Produces: default export `ShopPage`; a balance line; per item a card with name, blurb, price, a button labelled by status ("Buy", "Opens after the reveal", "Next season", "Not enough credits", "Already bought"), a "Pending approval" or "Redeemed" tag on owned items; a "How credits work" FAQ in the Markets FAQ style (tap to reveal) covering earning and the cap.

- [ ] **Step 1: Write failing tests** (`// @vitest-environment jsdom`, fireEvent, mock `api/shop`): items render with prices; buying calls `buy` and shows the new balance; a too-poor item's button is disabled; an after-reveal item is disabled before release; a failed buy shows the friendly message.
- [ ] **Step 2: Run:** `npx vitest run src/pages/ShopPage`. Expected: FAIL.
- [ ] **Step 3: Implement** `ShopPage` with the app's real components (`Screen`, `Card`, `Button`, `useToast`, the Markets FAQ pattern). Add the Profile Labs row and routes. Build `ShopMock` as a dev-gallery section showing the real page on a desktop frame and a phone frame (see `ShapesMock.tsx`).
- [ ] **Step 4: Run tests, `npx tsc -b`, then start the dev server and look at `/dev/shop` on both frames.** Expected: tests PASS, tsc clean, both frames fit the screen.
- [ ] **Step 5: Commit** (when told): `Shop page`.

### Task 7: Wire the games to earn credits

**Files:**
- Modify: `client/src/pages/labs/HigherLowerLab.tsx`, `client/src/pages/labs/SlotsLab.tsx`
- Test: `client/src/pages/labs/slotsEarn.test.tsx`, `client/src/pages/labs/higherLowerEarn.test.tsx`

**Interfaces:**
- Consumes: `earnHigherLower`, `spinSlots` (Task 5), `creditsForStreak` (Task 4).
- Produces: higher or lower calls `earnHigherLower(streak)` when the streak reaches a positive multiple of 3 and shows "+1 credit" briefly; the slot machine takes its three faces and outcome from `spinSlots()` (the face animation lands on the server's faces) and shows "+2 credits" on a jackpot; both ignore an error silently (the game still plays). `recordSpin` and the best-streak local records keep working.

- [ ] **Step 1: Write failing tests** mocking `api/shop`: a streak of 3 calls `earnHigherLower(3)`; a streak of 2 doesn't; a spin result `jackpot` shows the "+2" line and calls nothing else; a thrown error leaves the game playable.
- [ ] **Step 2: Run:** `npx vitest run src/pages/labs`. Expected: FAIL.
- [ ] **Step 3: Implement** the wiring in both pages.
- [ ] **Step 4: Run again.** Expected: PASS; `npx tsc -b` clean.
- [ ] **Step 5: Commit** (when told): `Labs games earn credits`.

### Task 8: Avatar ring and name flair

**Files:**
- Create: `supabase/migrations/20261203000400_cosmetics.sql`, `client/src/lib/shop/cosmetics.ts`, `client/src/ui/useCosmetics.ts`
- Modify: `client/src/ui/Avatar.tsx` (accept `cosmetic?: { ringColor: string | null }` and draw the ring), the member name spots that matter (Profile header, Markets leaderboard, Results, Home widgets; a `Flair` text component beside the name)
- Test: `supabase/tests/database/20_cosmetics.test.sql`, `client/src/lib/shop/cosmetics.test.ts`

**Interfaces:**
- Consumes: purchases (Task 1).
- Produces SQL: `member_cosmetics` view or function `member_cosmetics() returns table (user_id uuid, ring text, flair text)` returning, per member, the ring color (one of the pebble names or `gold`) and flair text from their latest `active` or `approved` `avatar_ring` / `name_flair` purchase payload; and `shop_set_cosmetic` is not needed (the choice is in the buy payload: `{ color }` for the ring, `{ text, custom }` for the flair). Produces TS: `ringClass(color: string | null): string | null` (a token class, `gold` maps to the lemon pebble), `FLAIR_PRESETS: string[]` (about eight short titles), `useCosmetics(): Record<string, { ring: string | null; flair: string | null }>` that fetches once.

- [ ] **Step 1: Write failing tests.** SQL: a member with an ring purchase shows that ring, one without shows null, a pending typed flair shows null until approved. TS: `ringClass` returns a token class for each allowed color and null for junk; `FLAIR_PRESETS` entries are short (under 24 characters).
- [ ] **Step 2: Run the TS test:** `npx vitest run src/lib/shop/cosmetics`. Expected: FAIL. (User runs the SQL.)
- [ ] **Step 3: Implement** the migration, `cosmetics.ts`, `useCosmetics.ts`, the `Avatar` ring prop and the `Flair` component; add the ring and flair to the Shop page buy flow (a color picker and a preset list with a typed option).
- [ ] **Step 4: Run tests and `npx tsc -b`.** Expected: PASS, clean. Check on `/dev/shop` that a ringed avatar and a flair render on both frames.
- [ ] **Step 5: Commit** (when told): `Avatar rings and name flair`.

### Task 9: Committee approval queue

**Files:**
- Create: `client/src/pages/committee/ShopQueuePage.tsx`
- Modify: `client/src/App.tsx` (route `profile/shop-queue`, committee only), `client/src/pages/ProfilePage.tsx` (a "Shop requests" row in the committee group)
- Test: `client/src/pages/committee/ShopQueuePage.test.tsx`

**Interfaces:**
- Consumes: `fetchPendingPurchases`, `reviewPurchase`, `redeemTicket` (Task 5).
- Produces: a list of pending purchases (who, item, the text or question they wrote) with Approve and Reject, and a section of unredeemed speech tickets with a "Redeem" button.

- [ ] **Step 1: Write failing tests:** pending items list with Approve and Reject; Approve calls `reviewPurchase(id, true)` and removes the row; Reject calls it with `false`; Redeem calls `redeemTicket`; a non-committee user is redirected.
- [ ] **Step 2: Run:** `npx vitest run src/pages/committee/ShopQueue`. Expected: FAIL.
- [ ] **Step 3: Implement** with the committee page components used in `BallotAdminPage`.
- [ ] **Step 4: Run tests and `npx tsc -b`.** Expected: PASS, clean.
- [ ] **Step 5: Commit** (when told): `Shop approval queue`.

### Task 10: After-reveal items: victory lap, hot take poll, asterisk

**Files:**
- Create: `supabase/migrations/20261203000500_shop_postreveal.sql`, `client/src/pages/home/shopWidgets.tsx`
- Modify: `client/src/pages/home/widgets.tsx` and `client/src/ui/logic/homeWidgets.ts` (new widgets `victoryLap` and `hotTake`), `client/src/lib/resultsView.ts` and `client/src/pages/results` card (asterisk footnote), `client/src/api/shop.ts` (reads)
- Test: `supabase/tests/database/21_shop_postreveal.test.sql`, `client/src/lib/shop/postreveal.test.ts`

**Interfaces:**
- Consumes: `shop_buy` payloads: victory lap `{ category_id }` (must be a category the buyer won), hot take `{ question }`, asterisk `{ category_id, text }`.
- Produces SQL: `hot_take_vote(p_purchase uuid, p_yes boolean) returns void` (one vote per member, only on an `approved` poll, only for a day after approval); `victory_laps()` and `hot_takes()` returning today's active rows with the buyer's name; `result_asterisks(p_season uuid)` returning approved asterisks by category. `shop_buy` for victory lap raises unless the buyer's nominee won that category. Produces TS: `ResultCard.asterisk?: string` set by `buildResultCards(categories, results, asterisks?)`.

- [ ] **Step 1: Write failing tests.** SQL: a victory lap for a category the buyer didn't win raises; a hot take vote counts once per member; an unapproved poll can't be voted on; an approved asterisk appears in `result_asterisks`. TS: `buildResultCards` with an asterisk map puts the text on the right card and leaves others untouched.
- [ ] **Step 2: Run the TS test:** `npx vitest run src/lib/shop/postreveal src/lib/resultsView`. Expected: FAIL.
- [ ] **Step 3: Implement** the migration, the widgets (a banner for the lap, a yes/no card for the poll) and the asterisk footnote on the result card (shown with a tap-to-open line, never replacing the winner).
- [ ] **Step 4: Run tests and `npx tsc -b`.** Expected: PASS, clean. Look at the Home widgets and a result card in `/dev/shop` on both frames.
- [ ] **Step 5: Commit** (when told): `Victory lap, hot take poll and asterisk`.

### Task 11: Acceptance speech ticket and name an award

**Files:**
- Create: `supabase/migrations/20261203000600_shop_ticket_award.sql`, `client/src/pages/labs/Tickets.tsx`
- Modify: `client/src/pages/ProfilePage.tsx` (Tickets row), the reveal page (`client/src/pages/results/WinnersPane.tsx`: a "Special awards" section), `client/src/api/shop.ts`
- Test: `supabase/tests/database/22_ticket_award.test.sql`, `client/src/pages/labs/Tickets.test.tsx`

**Interfaces:**
- Consumes: `shop_buy` (Task 1), `shop_review`, `shop_redeem`.
- Produces: the ticket card (`Tickets.tsx`) shows each owned ticket as a wallet-style card with a short code and its state (`Ready`, `Redeemed`); name-an-award payload `{ title, recipient_member_id, reason }`; `special_awards(p_season uuid)` returns approved awards (title, recipient name, buyer name, reason) for the reveal page and the Trophy shelf.

- [ ] **Step 1: Write failing tests.** SQL: a ticket can be redeemed once; an unapproved award isn't returned by `special_awards`; an approved one is. TS: the ticket card shows `Redeemed` after redeem; the awards section renders only approved awards.
- [ ] **Step 2: Run:** `npx vitest run src/pages/labs/Tickets`. Expected: FAIL.
- [ ] **Step 3: Implement** the migration, the ticket page and the awards section.
- [ ] **Step 4: Run tests and `npx tsc -b`.** Expected: PASS, clean.
- [ ] **Step 5: Commit** (when told): `Speech tickets and named awards`.

### Task 12: Next-season items: extra vote and MYOC auto acceptance (detail)

Both are tokens. They are bought after the reveal (like the after-reveal items) and spent on a LATER season's ballot or MYOC window: a token bought in season S only works in a season whose `id` differs from S. A spent token is marked `used`.

**Files:**
- Create: `supabase/migrations/20261203000600_shop_next_season.sql`, `supabase/tests/database/22_shop_next_season.test.sql`, `client/src/lib/shop/extraVotes.ts`, `client/src/lib/shop/extraVotes.test.ts`, `client/src/components/vote/ExtraVoteButton.tsx`, `client/src/components/myoc/AutoAcceptButton.tsx`
- Modify: `client/src/lib/shop/catalog.ts` (+ test: next-season items are sold once released), `client/src/api/shop.ts`, `client/src/api/votes.ts` (`fetchAllVotes`), `client/src/components/vote/CategoryVoteCard.tsx`, `client/src/pages/VotePage.tsx`, `client/src/components/myoc/SuggestView.tsx`, `client/src/pages/ShopPage.tsx` + `client/src/components/shop/ShopList.tsx` (token tags), `client/src/lib/patchNotes.ts`

**Interfaces:**
- SQL: `extra_vote_spend(p_ballot uuid, p_category uuid) returns void` (member; main ballot open; category on that ballot; the caller holds an `active` extra_vote bought in an EARLIER season; at most one spent per ballot; marks it `used` with `payload.ballot_id` and `payload.category_id`). `extra_votes_for_ballot(p_ballot uuid) returns table (voter_id uuid, category_id uuid)` (committee only). `myoc_use_auto(p_idea uuid) returns void` (author's own `submitted` idea in an open window; needs an `active` myoc_auto bought in an EARLIER season; sets the idea `accepted` through a guard bypass; marks the token `used` with `payload.idea_id`). `myoc_ideas_guard()` replaced with the same rules plus a transaction-local bypass flag `app.myoc_auto`.
- TS: `applyExtraVotes(votes: VoteRow[], extras: { voter_id: string; category_id: string }[]): VoteRow[]` adds one copy of that voter's current vote in that category for each extra, and does nothing when they have no vote there. `fetchAllVotes` returns the votes through it, so every committee tally, completion list and CSV picks it up (duplicate rows don't change who-voted counts). `spendExtraVote(ballotId, categoryId)`, `useAutoAcceptance(ideaId)`, `fetchMyTokens(userId)` in `api/shop.ts`.

- [ ] **Step 1: Write failing tests.** SQL 22: a token bought this season can't be spent (message "available from next season"); one bought in an earlier season can; a second spend on the same ballot is refused; a non-main or closed ballot is refused; the committee sees the extra in `extra_votes_for_ballot`, a member doesn't ("committee only"); `myoc_use_auto` accepts an own submitted idea once and not someone else's; the guard still blocks a member editing status directly. TS: `applyExtraVotes` doubles only the right voter's vote in the right category, ignores a voter without a vote, and keeps order; catalog: after release next-season items are "buy" (limit and balance still apply), before release "locked_until_reveal".
- [ ] **Step 2: Run the TS tests** (`npx vitest run src/lib/shop`). Expected: FAIL.
- [ ] **Step 3: Implement** the migration (SQL tests are run by the user), `extraVotes.ts`, the `fetchAllVotes` change, the catalog change, the API functions, the two buttons (a "Use extra vote" button on a voted category card while the ballot is open and a token is held; a "Use auto acceptance" button on a submitted idea while a token is held), and the Shop tags ("Ready" for an unspent token, "Used" once spent).
- [ ] **Step 4: Run tests and `npx tsc -b`.** Expected: PASS, clean.
- [ ] **Step 5: Commit** (when told): `Extra vote and MYOC auto acceptance`.

**Notes (my calls):** ties created by an extra vote are reported as ties, never auto-resolved (the tally already does this). Markets over/under lines settle from the raw vote rows and ignore extra votes. A token bought and not spent just stays `active`.

### Task 13: Patch notes and final check

**Files:**
- Modify: `client/src/lib/patchNotes.ts` (a 1.9.0 "Credits and the shop" entry)
- Test: the existing patch notes test

- [ ] **Step 1:** Add the entry (earning, the shop, what unlocks after the reveal).
- [ ] **Step 2: Run:** `cd client && npx tsc -b && npx vitest run`. Expected: tsc clean; the only failures are the baseline ones named in Global Constraints.
- [ ] **Step 3: Hand the SQL files (in migration order) and tests to the user to run and report.**
- [ ] **Step 4: Commit** (when told): `Patch notes: credits and the shop`.
