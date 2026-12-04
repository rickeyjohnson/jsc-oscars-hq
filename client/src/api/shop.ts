import { supabase } from "../supabaseClient"
import type { ShopItemId } from "../lib/shop/catalog"

export type PurchaseStatus = "active" | "pending" | "approved" | "rejected" | "redeemed" | "used"
export type PurchaseView = { id: string; itemId: ShopItemId; status: PurchaseStatus; payload: Record<string, unknown>; price: number; createdAt: string; userId: string; seasonId: string }

const FRIENDLY: [RegExp, string][] = [
    [/not enough credits/i, "You don't have enough credits for that."],
    [/not available yet/i, "That isn't available yet."],
    [/limit reached/i, "You already have that one this season."],
    [/committee only/i, "Only the committee can do that."],
    [/sign in/i, "Sign in to shop."],
    [/members only/i, "Only members can shop."],
    [/already redeemed/i, "That ticket was already used."],
    [/available from next season/i, "That token works from next season, not this one."],
    [/already used an extra vote/i, "You already used an extra vote on this ballot."],
    [/no extra vote/i, "You don't have an extra vote."],
    [/no auto acceptance/i, "You don't have an auto acceptance."],
    [/cannot be auto accepted/i, "That idea can't be auto accepted."],
    [/ballot is not open/i, "That ballot isn't open."],
]
export const friendlyShopError = (msg: string | undefined): string => FRIENDLY.find(([re]) => re.test(msg ?? ""))?.[1] ?? "Couldn't complete that. Try again."

// The shop tables and functions are not in the generated types until they are regenerated after the migrations run.
type Result = PromiseLike<{ data: unknown; error: { message?: string } | null }>
type Rpc = { rpc: (fn: string, args: Record<string, unknown>) => Result }
type Query = Result & { eq: (c: string, v: string) => Query; order: (c: string, o: { ascending: boolean }) => Query }
type Table = { from: (t: string) => { select: (c: string) => Query } }
const loose = supabase as unknown as Rpc & Table

async function call<T>(client: Rpc, fn: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await client.rpc(fn, args)
    if (error) throw new Error(friendlyShopError(error.message))
    return data as T
}

type PurchaseRow = { id: string; item_id: ShopItemId; status: PurchaseStatus; payload: Record<string, unknown> | null; price: number | string; created_at: string; user_id: string; season_id: string }
export const toPurchase = (r: PurchaseRow): PurchaseView => ({ id: r.id, itemId: r.item_id, status: r.status, payload: r.payload ?? {}, price: Number(r.price), createdAt: r.created_at, userId: r.user_id, seasonId: r.season_id })

export const buy = (item: ShopItemId, payload: Record<string, unknown> = {}, client: Rpc = loose) => call<string>(client, "shop_buy", { p_item: item, p_payload: payload })
export const reviewPurchase = (id: string, approve: boolean, client: Rpc = loose) => call<void>(client, "shop_review", { p_purchase: id, p_approve: approve })
export const redeemTicket = (id: string, client: Rpc = loose) => call<void>(client, "shop_redeem", { p_purchase: id })
export const earnHigherLower = (streak: number, client: Rpc = loose) => call<{ paid: number }>(client, "game_earn", { p_kind: "higher_lower", p_value: streak })
export type SlotSpin = { faces: [number, number, number]; outcome: "jackpot" | "pair" | "miss"; paid: number }
export const spinSlots = (faces: number, client: Rpc = loose) => call<SlotSpin>(client, "slot_spin", { p_faces: faces })

export async function fetchMyPurchases(userId: string, client: Table = loose): Promise<PurchaseView[]> {
    const { data, error } = await client.from("shop_purchases").select("*").eq("user_id", userId).order("created_at", { ascending: false })
    if (error) throw new Error(friendlyShopError(error.message))
    return ((data ?? []) as PurchaseRow[]).map(toPurchase)
}

/** Committee: everything that needs a call, or a ticket to redeem. */
export async function fetchQueue(client: Table = loose): Promise<PurchaseView[]> {
    const { data, error } = await client.from("shop_purchases").select("*").order("created_at", { ascending: true })
    if (error) throw new Error(friendlyShopError(error.message))
    return ((data ?? []) as PurchaseRow[]).map(toPurchase).filter((p) => p.status === "pending" || (p.itemId === "speech_ticket" && p.status === "active"))
}

// ---- After-reveal reads and the poll vote (security definer functions; see 20261203000500_shop_postreveal.sql)
export type HotTake = { purchaseId: string; name: string; question: string; yes: number; no: number; myVote: boolean | null }
export type VictoryLap = { purchaseId: string; name: string; category: string }
export type Asterisk = { categoryId: string; text: string; name: string }
export type SpecialAward = { purchaseId: string; title: string; recipient: string; buyer: string; reason: string | null }

export const fetchHotTakes = async (client: Rpc = loose): Promise<HotTake[]> =>
    (await call<{ purchase_id: string; name: string; question: string; yes_count: number; no_count: number; my_vote: boolean | null }[]>(client, "hot_takes", {})).map((r) => ({
        purchaseId: r.purchase_id, name: r.name, question: r.question, yes: Number(r.yes_count), no: Number(r.no_count), myVote: r.my_vote,
    }))
export const voteHotTake = (purchaseId: string, yes: boolean, client: Rpc = loose) => call<void>(client, "hot_take_vote", { p_purchase: purchaseId, p_yes: yes })
export const fetchVictoryLaps = async (client: Rpc = loose): Promise<VictoryLap[]> =>
    (await call<{ purchase_id: string; name: string; category: string }[]>(client, "victory_laps", {})).map((r) => ({ purchaseId: r.purchase_id, name: r.name, category: r.category }))
export const fetchAsterisks = async (seasonId: string, client: Rpc = loose): Promise<Asterisk[]> =>
    (await call<{ category_id: string; text: string; name: string }[]>(client, "result_asterisks", { p_season: seasonId })).map((r) => ({ categoryId: r.category_id, text: r.text, name: r.name }))
export const fetchSpecialAwards = async (seasonId: string, client: Rpc = loose): Promise<SpecialAward[]> =>
    (await call<{ purchase_id: string; title: string; recipient: string; buyer: string; reason: string | null }[]>(client, "special_awards", { p_season: seasonId })).map((r) => ({
        purchaseId: r.purchase_id, title: r.title, recipient: r.recipient, buyer: r.buyer, reason: r.reason,
    }))

// ---- Next-season tokens (see 20261203000600_shop_next_season.sql)
export const spendExtraVote = (ballotId: string, categoryId: string, client: Rpc = loose) => call<void>(client, "extra_vote_spend", { p_ballot: ballotId, p_category: categoryId })
export const redeemAutoAcceptance = (ideaId: string, client: Rpc = loose) => call<void>(client, "myoc_use_auto", { p_idea: ideaId })
/** Committee only; members get an error and callers treat that as no extras. */
export const fetchExtraVotes = (ballotId: string, client: Rpc = loose) => call<{ voter_id: string; category_id: string }[]>(client, "extra_votes_for_ballot", { p_ballot: ballotId })

/** My unspent tokens by item, plus where I already spent an extra vote on a ballot. */
export type Tokens = { extraVote: number; myocAuto: number; extraVoteSpent: Record<string, string> }
export const tokensFrom = (purchases: PurchaseView[]): Tokens => ({
    extraVote: purchases.filter((p) => p.itemId === "extra_vote" && p.status === "active").length,
    myocAuto: purchases.filter((p) => p.itemId === "myoc_auto" && p.status === "active").length,
    extraVoteSpent: Object.fromEntries(
        purchases.filter((p) => p.itemId === "extra_vote" && p.status === "used" && typeof p.payload.ballot_id === "string").map((p) => [p.payload.ballot_id as string, String(p.payload.category_id ?? "")]),
    ),
})
export const fetchMyTokens = async (userId: string): Promise<Tokens> => tokensFrom(await fetchMyPurchases(userId))
