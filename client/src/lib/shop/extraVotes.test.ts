import { describe, expect, it } from "vitest"
import { applyExtraVotes } from "./extraVotes"

const v = (voter_id: string, category_id: string, nominee_id: string) => ({ voter_id, category_id, nominee_id, updated_at: "t" })

describe("applyExtraVotes", () => {
    const votes = [v("a", "c1", "n1"), v("b", "c1", "n2"), v("a", "c2", "n3")]
    it("doubles only that voter's vote in that category", () => {
        const out = applyExtraVotes(votes, [{ voter_id: "a", category_id: "c1" }])
        expect(out).toHaveLength(4)
        expect(out.filter((x) => x.category_id === "c1" && x.nominee_id === "n1")).toHaveLength(2)
        expect(out.filter((x) => x.nominee_id === "n3")).toHaveLength(1)
    })
    it("does nothing for a voter with no vote there", () => {
        expect(applyExtraVotes(votes, [{ voter_id: "b", category_id: "c2" }])).toHaveLength(3)
    })
    it("no extras returns the same votes, untouched", () => {
        expect(applyExtraVotes(votes, [])).toBe(votes)
    })
})
