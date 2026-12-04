export type ShopItemId = "larry_refill" | "avatar_ring" | "name_flair" | "victory_lap" | "hot_take" | "asterisk" | "speech_ticket" | "name_award" | "myoc_auto" | "extra_vote"
export type ShopItem = { id: ShopItemId; name: string; price: number; availableFrom: "always" | "after_reveal" | "next_season"; needsApproval: boolean; blurb: string }

// Prices mirror the shop_items rows in supabase/migrations/20261203000100_shop_core.sql; keep them in step.
export const SHOP: ShopItem[] = [
    { id: "larry_refill", name: "Larry refill", price: 15, availableFrom: "always", needsApproval: false, blurb: "10 more Ask Larry questions today." },
    { id: "avatar_ring", name: "Avatar ring", price: 25, availableFrom: "always", needsApproval: false, blurb: "A colored or gold ring around your avatar." },
    { id: "name_flair", name: "Name flair", price: 40, availableFrom: "always", needsApproval: false, blurb: "A title next to your name. Pick one, or type your own for the committee to approve." },
    { id: "victory_lap", name: "Victory lap", price: 45, availableFrom: "after_reveal", needsApproval: false, blurb: "A Home banner celebrating one of your wins for a day." },
    { id: "hot_take", name: "Hot take poll", price: 50, availableFrom: "after_reveal", needsApproval: true, blurb: "A yes or no question about the results, on Home for a day. The committee approves it." },
    { id: "asterisk", name: "Asterisk", price: 60, availableFrom: "after_reveal", needsApproval: true, blurb: "A footnote on a result, like Winner*: *rigged. The committee approves it." },
    { id: "speech_ticket", name: "Acceptance speech ticket", price: 80, availableFrom: "after_reveal", needsApproval: false, blurb: "Show it to the committee on ceremony night for speech time. Works once." },
    { id: "name_award", name: "Name an award", price: 250, availableFrom: "after_reveal", needsApproval: true, blurb: "Name a one-off award and pick who wins it. The committee approves it." },
    { id: "myoc_auto", name: "MYOC auto acceptance", price: 300, availableFrom: "next_season", needsApproval: false, blurb: "A token: your idea in a later season's MYOC window is accepted without a review." },
    { id: "extra_vote", name: "Extra vote", price: 500, availableFrom: "next_season", needsApproval: false, blurb: "A token: on a later season's ballot, your vote counts double in one category of your pick." },
]

export type ItemStatus = "buy" | "locked_until_reveal" | "too_poor" | "limit_reached"

export function itemStatus(item: ShopItem, ctx: { released: boolean; balance: number; ownedThisSeason: number; limit: number | null }): ItemStatus {
    // Both groups are sold once results are out; a next-season item is then a token that works on a later season's ballot.
    if (item.availableFrom !== "always" && !ctx.released) return "locked_until_reveal"
    if (ctx.limit != null && ctx.ownedThisSeason >= ctx.limit) return "limit_reached"
    if (ctx.balance < item.price) return "too_poor"
    return "buy"
}

/** Once per season. */
export const ITEM_LIMIT: Partial<Record<ShopItemId, number>> = { name_award: 1, myoc_auto: 1, extra_vote: 1 }
