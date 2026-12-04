import { supabase } from "../supabaseClient"
import { prices } from "../lib/markets/lmsr"

export type MarketOutcome = { outcomeId: string; nomineeId: string | null; name: string; q: number; price: number }
export type LineMetric = "share" | "votes" | "turnout" | "wins"
export type MarketView = {
    id: string
    /** A nominee market for a ballot category, or an over/under line on a number. */
    kind: "category" | "line"
    metric?: LineMetric
    lineValue?: number
    categoryId: string | null
    title: string
    status: "open" | "settled"
    outcomes: MarketOutcome[]
    /** One row per point in time, one percent per outcome (same order as `outcomes`). */
    history: number[][]
    myShares: Record<string, number>
}
export type LeaderRow = { user_id: string; name: string; balance: number; /** Lifetime market profit; shopping and game earnings do not move it. Older databases omit it. */ profit?: number }

type Raw = {
    markets: { id: string; category_id: string | null; status: string; kind?: string; title?: string | null; metric?: string | null; line_value?: number | string | null }[]
    categories: { id: string; name: string }[]
    outcomes: { id: string; market_id: string; nominee_id: string | null; side?: string | null; q: number }[]
    nominees: { id: string; display_name: string }[]
    trades: { market_id: string; outcome_id: string; shares: number; created_at: string }[]
    positions: { outcome_id: string; shares: number }[]
}

/** Joins the raw tables into one view per market. The price chart is rebuilt by rewinding each trade from today's share counts. */
export function buildMarkets(raw: Raw): MarketView[] {
    return raw.markets.map((m) => {
        const outs = raw.outcomes.filter((o) => o.market_id === m.id).sort((a, b) => a.id.localeCompare(b.id))
        const names = new Map(raw.nominees.map((n) => [n.id, n.display_name]))
        const q = outs.map((o) => o.q)
        const rows: number[][] = [q.slice()]
        const trades = raw.trades.filter((t) => t.market_id === m.id).sort((a, b) => b.created_at.localeCompare(a.created_at))
        for (const t of trades) {
            const i = outs.findIndex((o) => o.id === t.outcome_id)
            if (i >= 0) q[i] -= t.shares
            rows.unshift(q.slice())
        }
        const history = rows.map((r) => prices(r).map((p) => Math.round(p * 100)))
        const now = prices(outs.map((o) => o.q))
        const mine: Record<string, number> = {}
        for (const p of raw.positions) if (outs.some((o) => o.id === p.outcome_id)) mine[p.outcome_id] = p.shares
        return {
            id: m.id,
            kind: m.kind === "line" ? "line" : "category",
            metric: (m.metric ?? undefined) as LineMetric | undefined,
            lineValue: m.line_value == null ? undefined : Number(m.line_value),
            categoryId: m.category_id,
            title: m.title ?? raw.categories.find((c) => c.id === m.category_id)?.name ?? "Category",
            status: m.status === "settled" ? "settled" : "open",
            outcomes: outs.map((o, i) => ({ outcomeId: o.id, nomineeId: o.nominee_id, name: o.side ? (o.side === "over" ? "Over" : "Under") : (o.nominee_id ? names.get(o.nominee_id) : undefined) ?? "Someone", q: o.q, price: now[i] })),
            history,
            myShares: mine,
        }
    })
}

const FRIENDLY: [RegExp, string][] = [
    [/trading closed/i, "Trading is closed."],
    [/submit your ballot/i, "Submit your ballot to unlock trading."],
    [/committee is view only/i, "Ballots are closed, so the committee can only watch."],
    [/not enough credits/i, "You don't have enough credits."],
    [/do not hold that many/i, "You don't hold that many shares."],
    [/already has a market/i, "That category already has a market."],
    [/already in this market/i, "They're already in this market."],
    [/exactly 3/i, "Pick exactly 3 nominees."],
    [/people already traded/i, "People already traded on that, so it can't be removed."],
    [/market is closed/i, "That market is closed."],
    [/line already exists/i, "That line already exists."],
    [/bad line/i, "That number isn't allowed."],
]
export const friendlyMarketError = (msg: string | undefined): string => FRIENDLY.find(([re]) => re.test(msg ?? ""))?.[1] ?? "Couldn't complete that. Try again."

// The market tables and functions are not in the generated types until they are regenerated after the migrations run.
type Rpc = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string } | null }> }
type Table = {
    from: (t: string) => { select: (c: string) => PromiseLike<{ data: unknown; error: { message?: string } | null }> & { eq: (c: string, v: string) => PromiseLike<{ data: unknown; error: { message?: string } | null }> } }
}
const loose = supabase as unknown as Rpc & Table

async function call<T>(client: Rpc, fn: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await client.rpc(fn, args)
    if (error) throw new Error(friendlyMarketError(error.message))
    return data as T
}

export const trade = (outcomeId: string, side: "buy" | "sell", amount: number, client: Rpc = loose) =>
    call<{ price: number; balance: number; shares: number }>(client, "market_trade", { p_outcome: outcomeId, p_side: side, p_amount: amount })
export const addCategory = (categoryId: string, nomineeIds: string[], seedPrices: number[], client: Rpc = loose) =>
    call<string>(client, "market_add_category", { p_category: categoryId, p_nominees: nomineeIds, p_seed_prices: seedPrices })
export const addOutcome = (marketId: string, nomineeId: string, client: Rpc = loose) => call<string>(client, "market_add_outcome", { p_market: marketId, p_nominee: nomineeId })
export const removeMarket = (marketId: string, outcomeId?: string, client: Rpc = loose) => call<void>(client, "market_remove", { p_market: marketId, p_outcome: outcomeId ?? null })
export type NewLine = { metric: LineMetric; categoryId?: string; nomineeId?: string; memberId?: string; line: number }
export const createLine = (l: NewLine, client: Rpc = loose) =>
    call<string>(client, "market_create_line", { p_metric: l.metric, p_category: l.categoryId ?? null, p_nominee: l.nomineeId ?? null, p_member: l.memberId ?? null, p_line: l.line })
export const settleMarkets = (seasonId: string, client: Rpc = loose) => call<number>(client, "market_settle_season", { p_season: seasonId })
export const fetchLeaderboard = (seasonId: string, client: Rpc = loose) => call<LeaderRow[]>(client, "market_leaderboard", { p_season: seasonId })

async function rows<T>(table: string, cols: string, c: Table = loose): Promise<T[]> {
    const { data, error } = await c.from(table).select(cols)
    if (error) throw new Error(error.message ?? "load failed")
    return (data ?? []) as T[]
}

/** All markets for the season. A not-yet-deployed table reads as no markets. */
export async function fetchMarkets(seasonId: string): Promise<MarketView[]> {
    try {
        const markets = (await rows<Raw["markets"][number] & { season_id: string }>("markets", "id, category_id, status, season_id, kind, title, metric, line_value")).filter((m) => m.season_id === seasonId)
        if (markets.length === 0) return []
        const ids = new Set(markets.map((m) => m.id))
        const [categories, outcomes, nominees, trades, positions] = await Promise.all([
            rows<Raw["categories"][number]>("categories", "id, name"),
            rows<Raw["outcomes"][number]>("market_outcomes", "id, market_id, nominee_id, side, q"),
            rows<Raw["nominees"][number]>("nominees", "id, display_name"),
            rows<Raw["trades"][number]>("market_trades", "market_id, outcome_id, shares, created_at"),
            rows<Raw["positions"][number]>("market_positions", "outcome_id, shares"),
        ])
        return buildMarkets({ markets, categories, outcomes: outcomes.filter((o) => ids.has(o.market_id)), nominees, trades: trades.filter((t) => ids.has(t.market_id)), positions })
    } catch {
        return []
    }
}

export async function fetchBalance(): Promise<number> {
    try {
        const { data } = await supabase.auth.getSession()
        const uid = data.session?.user.id
        if (!uid) return 100
        const { data: acc, error } = await loose.from("market_accounts").select("balance").eq("user_id", uid)
        if (error) return 100
        return Number((acc as { balance: number }[] | null)?.[0]?.balance ?? 100)
    } catch {
        return 100
    }
}
