import { describe, expect, it } from "vitest"
import { ceremonyOver } from "./time"

describe("ceremonyOver", () => {
    const at = new Date(2026, 11, 4, 14, 0).toISOString()
    it("is not over on the ceremony day, even after it starts", () => {
        expect(ceremonyOver(at, new Date(2026, 11, 4, 13, 0))).toBe(false)
        expect(ceremonyOver(at, new Date(2026, 11, 4, 23, 59))).toBe(false)
    })
    it("is over from the next day", () => {
        expect(ceremonyOver(at, new Date(2026, 11, 5, 0, 0))).toBe(true)
        expect(ceremonyOver(at, new Date(2026, 11, 9, 8, 0))).toBe(true)
    })
    it("is not over with no date", () => {
        expect(ceremonyOver(null, new Date(2027, 0, 1))).toBe(false)
        expect(ceremonyOver("garbage", new Date(2027, 0, 1))).toBe(false)
    })
})
