import { describe, expect, it } from "vitest"
import { SHOP, itemStatus } from "./catalog"

const item = (id: string) => SHOP.find((i) => i.id === id)!
const ctx = { released: false, balance: 100, ownedThisSeason: 0, limit: null as number | null }

describe("shop catalog", () => {
    it("has the 10 items at the agreed prices", () => {
        expect(Object.fromEntries(SHOP.map((i) => [i.id, i.price]))).toEqual({
            larry_refill: 15, avatar_ring: 25, name_flair: 40, victory_lap: 45, hot_take: 50, asterisk: 60, speech_ticket: 80, name_award: 250, myoc_auto: 300, extra_vote: 500,
        })
    })
    it("always-items are buyable, or too poor", () => {
        expect(itemStatus(item("larry_refill"), ctx)).toBe("buy")
        expect(itemStatus(item("avatar_ring"), { ...ctx, balance: 24 })).toBe("too_poor")
    })
    it("after-reveal items wait for the reveal", () => {
        expect(itemStatus(item("victory_lap"), ctx)).toBe("locked_until_reveal")
        expect(itemStatus(item("victory_lap"), { ...ctx, released: true })).toBe("buy")
    })
    it("next-season tokens are sold once the results are out, and not before", () => {
        expect(itemStatus(item("extra_vote"), ctx)).toBe("locked_until_reveal")
        expect(itemStatus(item("extra_vote"), { ...ctx, released: true, balance: 900 })).toBe("buy")
        expect(itemStatus(item("extra_vote"), { ...ctx, released: true, balance: 400 })).toBe("too_poor")
    })
    it("a once-per-season item stops at its limit", () => {
        expect(itemStatus(item("name_award"), { released: true, balance: 900, ownedThisSeason: 1, limit: 1 })).toBe("limit_reached")
    })
})
