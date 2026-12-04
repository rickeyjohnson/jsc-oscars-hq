import { describe, expect, it } from "vitest"
import { buildResultCards } from "../resultsView"

const cat = (id: string, name: string) => ({ id, name, description: "", order: 1, nominee_mode: "member", allow_member_add: false, nominees: [{ id: `${id}n`, display_name: "A", type: "member", member_ids: [] }] }) as never
const win = (id: string) => ({ category_id: id, decided_ballot_id: "b", winner_nominee_id: `${id}n`, nominee_ids: [`${id}n`], top3_nominee_ids: [`${id}n`], decided_by: null }) as never

describe("asterisks on result cards", () => {
    it("puts the footnote on the right card and leaves the others alone", () => {
        const cards = buildResultCards([cat("c1", "Best Room"), cat("c2", "Best Snack")], { c1: win("c1"), c2: win("c2") }, { c1: [{ text: "*rigged", name: "Kadin" }] })
        expect(cards[0].asterisks).toEqual([{ text: "*rigged", name: "Kadin" }])
        expect(cards[1].asterisks).toBeUndefined()
    })
    it("no footnotes given means none on any card", () => {
        const [c] = buildResultCards([cat("c1", "Best Room")], { c1: win("c1") })
        expect(c.asterisks).toBeUndefined()
    })
})
