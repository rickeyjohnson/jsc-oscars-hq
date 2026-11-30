import { describe, expect, it } from "vitest"
import { isGroupAward, shelfText, type Trophy } from "./shelf"

const t = (semester: string, award: string | null, i = 0): Trophy => ({ key: `${semester}${i}${award}`, semester, award, awardId: award ? `id${i}` : null })

describe("shelf text", () => {
    it("spots group awards by their suffix", () => {
        expect(isGroupAward("Best Duo (with Rickey)")).toBe(true)
        expect(isGroupAward("1st Team All-Goon (group of 5)")).toBe(true)
        expect(isGroupAward("MTV Cribs (The Clapp)")).toBe(true)
        expect(isGroupAward("Coldest Takes")).toBe(false)
    })
    it("lists named awards by semester with totals and a count per semester, skipping unnamed trophies", () => {
        const text = shelfText([t("Spring 26", "Best Room"), t("Spring 26", "Best Duo (with Sam)", 1), t("Fall 25", "Mr. Clean"), t("Fall 25", null, 2)], "Rickey")
        expect(text).toBe("Rickey's JSC Oscars trophies\n3 total · 2 solo · 1 group\n\nSpring 26 (2)\n• Best Room\n• Best Duo (with Sam)\n\nFall 25 (1)\n• Mr. Clean")
    })
    it("is empty when nothing is named", () => {
        expect(shelfText([t("Fall 25", null)])).toBe("")
    })
})

describe("pending claims", () => {
    it("marks an award not yet approved on the shelf", async () => {
        const { buildShelf } = await import("./shelf")
        const model = { sems: [{ label: "Fall 25", short: "F25", order: 1, approx: false, current: false }], members: [{ id: "m", name: "Rickey" }], cells: { m: [{ noms: 5, wins: 0 }] } } as never
        const shelf = buildShelf(model, "m", [{ id: "a", member_id: "m", semester: "Fall 25", award: "Mr. Clean", verified: false }, { id: "b", member_id: "m", semester: "Fall 25", award: "Gamer Girl" }])
        expect(shelf.find((x) => x.award === "Mr. Clean")?.verified).toBe(false)
        expect(shelf.find((x) => x.award === "Gamer Girl")?.verified).toBe(true)
    })
})
