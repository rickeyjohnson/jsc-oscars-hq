import { describe, expect, it } from "vitest"
import { closingSoonReminder, type BallotSummary } from "./voting"

const NOW = new Date("2026-12-01T12:00:00Z")
const H = 3_600_000
const bs = (o: Partial<BallotSummary>): BallotSummary => ({ id: "b", season_id: "S", parent_ballot_id: null, name: "B", round: "main", status: "open", opens_at: new Date(NOW.getTime() - 5 * H).toISOString(), closes_at: new Date(NOW.getTime() + 5 * H).toISOString(), category_count: 4, my_vote_count: 1, ...o })

describe("closingSoonReminder", () => {
    it("nudges for an open ballot closing within a day, with the categories left", () => {
        expect(closingSoonReminder([bs({})], NOW)?.left).toBe(3)
    })
    it("stays quiet when fully voted, closing later, or a draft", () => {
        expect(closingSoonReminder([bs({ my_vote_count: 4 })], NOW)).toBeNull()
        expect(closingSoonReminder([bs({ closes_at: new Date(NOW.getTime() + 30 * H).toISOString() })], NOW)).toBeNull()
        expect(closingSoonReminder([bs({ status: "draft" })], NOW)).toBeNull()
    })
    it("picks the soonest closing", () => {
        const a = bs({ id: "a", closes_at: new Date(NOW.getTime() + 10 * H).toISOString() })
        const b = bs({ id: "b", closes_at: new Date(NOW.getTime() + 2 * H).toISOString() })
        expect(closingSoonReminder([a, b], NOW)?.ballot.id).toBe("b")
    })
})
