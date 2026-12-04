import { beforeEach, describe, expect, it } from "vitest"
import { cosmeticFor, ringClass, setCosmetics } from "./cosmetics"
import { FLAIR_PRESETS } from "./forms"

describe("cosmetics", () => {
    beforeEach(() => setCosmetics([]))
    it("ringClass knows the allowed colors and nothing else", () => {
        for (const c of ["sky", "gold", "cherry"]) expect(ringClass(c)).toContain("ring-")
        expect(ringClass("neon")).toBeNull()
        expect(ringClass("constructor")).toBeNull()
        expect(ringClass(null)).toBeNull()
    })
    it("flair presets are short", () => {
        expect(FLAIR_PRESETS.every((p) => p.length < 24)).toBe(true)
    })
    it("looks a member up by id or by name", () => {
        setCosmetics([{ member_id: "m1", name: "Kadin", ring: "gold", flair: "The Snub" }, { member_id: "m2", name: "Rickey", ring: "bogus", flair: null }])
        expect(cosmeticFor({ memberId: "m1" })).toEqual({ ring: "gold", flair: "The Snub" })
        expect(cosmeticFor({ name: "kadin" })?.flair).toBe("The Snub")
        expect(cosmeticFor({ memberId: "m2" })).toBeNull()
    })
})
