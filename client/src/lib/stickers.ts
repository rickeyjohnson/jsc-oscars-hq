import type { Ballot } from "../types"

export const STICKERS = ["vote-star", "i-voted-court", "ballot-box", "your-vote-matters", "vote-your-voice", "vote-bang", "i-voted-twice"] as const
export const stickerSrc = (name: string): string => `/stickers/${name}.png`

const hash = (s: string): number => {
    let h = 0
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
    return h
}
/** Random-looking but fixed: the same member and ballot always get the same sticker. */
export const stickerFor = (memberId: string, ballotId: string): string => STICKERS[hash(`${memberId}:${ballotId}`) % STICKERS.length]

/** Every sticker once, in an order that is fixed for this member. */
export const stickerOrder = (memberId: string): string[] => [...STICKERS].sort((a, b) => hash(`${memberId}:${a}`) - hash(`${memberId}:${b}`))

/**
 * Hands out stickers oldest first, using every one of them once before any repeats.
 * `items` are everything the member earned (current and past ballots); the result maps each key to its sticker.
 */
export function assignStickers(memberId: string, items: { key: string; at: number }[]): Record<string, string> {
    const order = stickerOrder(memberId)
    const out: Record<string, string> = {}
    ;[...items].sort((a, b) => a.at - b.at || a.key.localeCompare(b.key)).forEach((it, i) => {
        out[it.key] = order[i % order.length]
    })
    return out
}

/** Main ballots and tiebreakers earn a sticker. Live Voting ballots and committee rounds do not. */
export const givesSticker = (b: Pick<Ballot, "round" | "status" | "name">): boolean =>
    b.status !== "draft" && (b.round === "main" || b.round === "tiebreak") && !/live voting/i.test(b.name)

export type StickerBallot = Pick<Ballot, "id" | "name" | "round" | "status" | "opens_at" | "closes_at"> & { my_vote_count?: number }
/** `at` is when they submitted; null when they voted on the open ballot but have not submitted (no time to show). */
export type StickerRow = { ballot: StickerBallot; at: string | null; sticker: string }

/** On the ballot that is open right now, having voted is enough. Anywhere else a sticker needs a submission. */
const isOpenNow = (b: StickerBallot, now: Date): boolean => b.status === "open" && new Date(b.opens_at).getTime() <= now.getTime() && new Date(b.closes_at).getTime() > now.getTime()
const earned = (b: StickerBallot, submissions: Record<string, string>, now: Date): boolean => Boolean(submissions[b.id]) || (isOpenNow(b, now) && (b.my_vote_count ?? 0) > 0)

/** Ballots the member submitted that earn a sticker, newest submission first. */
export function stickerRows(ballots: StickerBallot[], submissions: Record<string, string>, memberId: string, now: Date = new Date(), assigned: Record<string, string> = {}): StickerRow[] {
    const t = (r: StickerRow) => new Date(r.at ?? r.ballot.opens_at).getTime()
    return ballots
        .filter((b) => givesSticker(b) && earned(b, submissions, now))
        .map((b) => ({ ballot: b, at: submissions[b.id] ?? null, sticker: assigned[b.id] ?? stickerFor(memberId, b.id) }))
        .sort((a, b) => t(b) - t(a))
}

/**
 * The sticker on the top logo: the member submitted the newest ballot that has opened (while it was open),
 * and the season isn't over. A newer ballot opening, or results going out, takes it off.
 */
export function logoSticker(ballots: StickerBallot[], submissions: Record<string, string>, memberId: string, season: { results_released_at: string | null } | null, now: Date, assigned: Record<string, string> = {}): string | null {
    if (season?.results_released_at) return null
    const current = ballots
        .filter((b) => givesSticker(b) && new Date(b.opens_at).getTime() <= now.getTime())
        .sort((a, b) => new Date(b.opens_at).getTime() - new Date(a.opens_at).getTime())[0]
    if (!current) return null
    if (!earned(current, submissions, now)) return null
    const at = submissions[current.id]
    if (at && new Date(at).getTime() > new Date(current.closes_at).getTime()) return null
    return assigned[current.id] ?? stickerFor(memberId, current.id)
}

/** `at` is null when the time is unknown (Fall 23). Those count as the oldest. */
export type PastStickerRow = { season: string; label: string; at: string | null; sticker: string }

/** Stickers for votes in past semesters, newest first. Same member and ballot always get the same sticker. */
export function pastStickerRows(votes: { season_label: string; ballot_label: string; voted_at: string | null }[], memberId: string, assigned: Record<string, string> = {}): PastStickerRow[] {
    return votes
        .map((v) => ({ season: v.season_label, label: v.ballot_label, at: v.voted_at, sticker: assigned[`past:${v.ballot_label}`] ?? stickerFor(memberId, `past:${v.ballot_label}`) }))
        .sort((a, b) => (b.at ? new Date(b.at).getTime() : 0) - (a.at ? new Date(a.at).getTime() : 0))
}

type PastVoteLike = { season_label: string; ballot_label: string; voted_at: string | null }

/** Everything the stickers page and the logo show, with stickers handed out in order across all of it. */
export function buildStickers(ballots: StickerBallot[], submissions: Record<string, string>, past: PastVoteLike[], memberId: string, season: { results_released_at: string | null } | null, now: Date): { rows: StickerRow[]; past: PastStickerRow[]; logo: string | null } {
    const items = [
        ...ballots.filter((b) => givesSticker(b) && earned(b, submissions, now)).map((b) => ({ key: b.id, at: new Date(submissions[b.id] ?? b.opens_at).getTime() })),
        ...past.map((v) => ({ key: `past:${v.ballot_label}`, at: v.voted_at ? new Date(v.voted_at).getTime() : 0 })),
    ]
    const assigned = assignStickers(memberId, items)
    return { rows: stickerRows(ballots, submissions, memberId, now, assigned), past: pastStickerRows(past, memberId, assigned), logo: logoSticker(ballots, submissions, memberId, season, now, assigned) }
}
