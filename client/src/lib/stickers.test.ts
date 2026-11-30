import { describe, expect, it } from "vitest"
import { givesSticker, logoSticker, stickerFor, stickerRows, type StickerBallot } from "./stickers"

const NOW = new Date("2026-12-02T12:00:00Z")
const H = 3_600_000
const iso = (ms: number) => new Date(NOW.getTime() + ms).toISOString()
const b = (o: Partial<StickerBallot> & { id: string }): StickerBallot => ({ name: "Main", round: "main", status: "open", opens_at: iso(-10 * H), closes_at: iso(10 * H), ...o })

describe("voting stickers", () => {
    it("gives the same sticker for the same member and ballot", () => {
        expect(stickerFor("m1", "b1")).toBe(stickerFor("m1", "b1"))
    })
    it("only main ballots and tiebreakers earn one, never Live Voting or drafts", () => {
        expect(givesSticker(b({ id: "a" }))).toBe(true)
        expect(givesSticker(b({ id: "a", round: "tiebreak" }))).toBe(true)
        expect(givesSticker(b({ id: "a", name: "JSC Oscars Fall 2026: Live Voting 1" }))).toBe(false)
        expect(givesSticker(b({ id: "a", round: "committee" }))).toBe(false)
        expect(givesSticker(b({ id: "a", status: "draft" }))).toBe(false)
    })
    it("lists submitted ballots newest first", () => {
        const rows = stickerRows([b({ id: "a" }), b({ id: "c" }), b({ id: "x", name: "Live Voting 2" })], { a: iso(-5 * H), c: iso(-2 * H), x: iso(-1 * H) }, "m1")
        expect(rows.map((r) => r.ballot.id)).toEqual(["c", "a"])
    })
    it("puts a sticker on the logo only for the newest opened ballot, once submitted", () => {
        const old = b({ id: "old", opens_at: iso(-100 * H), closes_at: iso(-50 * H) })
        const cur = b({ id: "cur" })
        expect(logoSticker([old, cur], { cur: iso(-2 * H) }, "m1", null, NOW)).not.toBeNull()
        expect(logoSticker([old, cur], {}, "m1", null, NOW)).toBeNull()
    })
    it("on the open ballot, having voted is enough; on a closed one a submission is needed", () => {
        const cur = b({ id: "cur" })
        expect(logoSticker([cur], {}, "m1", null, NOW)).toBeNull()
        expect(logoSticker([{ ...cur, my_vote_count: 3 }], {}, "m1", null, NOW)).not.toBeNull()
        const closed = b({ id: "old", status: "closed", closes_at: iso(-1 * H) })
        expect(logoSticker([{ ...closed, my_vote_count: 3 }], {}, "m1", null, NOW)).toBeNull()
        expect(stickerRows([{ ...cur, my_vote_count: 2 }], {}, "m1", NOW)[0].at).toBeNull()
    })
    it("takes it off when the next ballot opens or the season is over", () => {
        const cur = b({ id: "cur" })
        const next = b({ id: "next", opens_at: iso(-1 * H), closes_at: iso(20 * H) })
        expect(logoSticker([cur, next], { cur: iso(-2 * H) }, "m1", null, NOW)).toBeNull()
        expect(logoSticker([cur], { cur: iso(-2 * H) }, "m1", { results_released_at: iso(-1 * H) }, NOW)).toBeNull()
    })
    it("ignores a Live Voting ballot when picking the current one, and a submission after close", () => {
        const main = b({ id: "main" })
        const live = b({ id: "live", name: "Live Voting 1", opens_at: iso(-1 * H) })
        expect(logoSticker([main, live], { main: iso(-2 * H) }, "m1", null, NOW)).not.toBeNull()
        expect(logoSticker([main], { main: iso(11 * H) }, "m1", null, NOW)).toBeNull()
    })
})

describe("past stickers", () => {
    it("lists past votes newest first, with a fixed sticker for each", async () => {
        const { pastStickerRows } = await import("./stickers")
        const rows = pastStickerRows([{ season_label: "Fall 24", ballot_label: "Fall 24 Ballot", voted_at: "2024-12-02T21:00:00Z" }, { season_label: "Spring 26", ballot_label: "Spring 26 Ballot", voted_at: "2026-04-26T21:00:00Z" }], "m1")
        expect(rows.map((r) => r.label)).toEqual(["Spring 26 Ballot", "Fall 24 Ballot"])
        expect(pastStickerRows([{ season_label: "Fall 24", ballot_label: "Fall 24 Ballot", voted_at: "2024-12-02T21:00:00Z" }], "m1")[0].sticker).toBe(rows[1].sticker)
    })
})

describe("sticker order", () => {
    it("uses every sticker once before repeating, oldest first", async () => {
        const { assignStickers, STICKERS } = await import("./stickers")
        const items = Array.from({ length: 10 }, (_, i) => ({ key: `k${i}`, at: i }))
        const got = assignStickers("m1", items)
        const first = items.slice(0, STICKERS.length).map((x) => got[x.key])
        expect(new Set(first).size).toBe(STICKERS.length)
        expect(got.k7).toBe(got.k0)
        expect(got.k8).toBe(got.k1)
    })
    it("gives the same order to the same member every time", async () => {
        const { assignStickers } = await import("./stickers")
        const items = [{ key: "a", at: 1 }, { key: "b", at: 2 }]
        expect(assignStickers("m1", items)).toEqual(assignStickers("m1", items))
    })
    it("buildStickers numbers past and current ballots together without a repeat", async () => {
        const { buildStickers } = await import("./stickers")
        const ballots = [b({ id: "cur" })]
        const past = ["a", "b", "c"].map((l, i) => ({ season_label: "S", ballot_label: l, voted_at: new Date(2025, i, 1).toISOString() }))
        const r = buildStickers(ballots, { cur: iso(-2 * H) }, past, "m1", null, NOW)
        const all = [...r.past.map((x) => x.sticker), r.rows[0].sticker]
        expect(new Set(all).size).toBe(4)
        expect(r.logo).toBe(r.rows[0].sticker)
    })
})

describe("unknown past times", () => {
    it("a past vote with no time is the oldest and still gets a sticker", async () => {
        const { buildStickers } = await import("./stickers")
        const past = [{ season_label: "Fall 23", ballot_label: "Fall 23 Ballot", voted_at: null }, { season_label: "Fall 24", ballot_label: "Fall 24 Ballot", voted_at: "2024-12-02T21:00:00Z" }]
        const r = buildStickers([], {}, past, "m1", null, NOW)
        expect(r.past.map((x) => x.label)).toEqual(["Fall 24 Ballot", "Fall 23 Ballot"])
        expect(r.past[1].at).toBeNull()
        expect(r.past[0].sticker).not.toBe(r.past[1].sticker)
    })
})
