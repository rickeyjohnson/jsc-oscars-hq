export type TradeAccess = "open" | "needs_submit" | "closed" | "committee_view"

/** What this member can do on the markets page right now. Mirrors market_check_can_trade in the database. */
export function tradeAccess(i: { now: Date; ceremonyAt: string | null; releasedAt: string | null; submitted: boolean; isCommittee: boolean; mainBallotOpen: boolean }): TradeAccess {
    const end = Math.min(i.ceremonyAt ? new Date(i.ceremonyAt).getTime() : Infinity, i.releasedAt ? new Date(i.releasedAt).getTime() : Infinity)
    if (i.now.getTime() >= end) return "closed"
    if (!i.submitted) return "needs_submit"
    if (i.isCommittee && !i.mainBallotOpen) return "committee_view"
    return "open"
}
