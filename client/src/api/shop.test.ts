import { describe, expect, it, vi } from "vitest"
import { buy, earnHigherLower, friendlyShopError, spinSlots, toPurchase } from "./shop"

const ok = (data: unknown) => ({ rpc: vi.fn().mockResolvedValue({ data, error: null }) })

describe("shop api", () => {
    it("buy calls shop_buy with the item and payload", async () => {
        const c = ok("p1")
        await expect(buy("avatar_ring", { color: "gold" }, c)).resolves.toBe("p1")
        expect(c.rpc).toHaveBeenCalledWith("shop_buy", { p_item: "avatar_ring", p_payload: { color: "gold" } })
    })
    it("earnHigherLower sends the streak", async () => {
        const c = ok({ paid: 1 })
        await earnHigherLower(3, c)
        expect(c.rpc).toHaveBeenCalledWith("game_earn", { p_kind: "higher_lower", p_value: 3 })
    })
    it("spinSlots returns the server roll", async () => {
        const c = ok({ faces: [1, 1, 1], outcome: "jackpot", paid: 2 })
        await expect(spinSlots(14, c)).resolves.toEqual({ faces: [1, 1, 1], outcome: "jackpot", paid: 2 })
    })
    it("a database error becomes plain words", async () => {
        const c = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: "not enough credits" } }) }
        await expect(buy("larry_refill", {}, c)).rejects.toThrow("You don't have enough credits for that.")
        expect(friendlyShopError("boom")).toMatch(/try again/i)
    })
    it("maps a purchase row", () => {
        expect(toPurchase({ id: "x", item_id: "asterisk", status: "pending", payload: null, price: "60.0000", created_at: "t", user_id: "u", season_id: "s" })).toMatchObject({ itemId: "asterisk", price: 60, payload: {} })
    })
})

import { tokensFrom, redeemAutoAcceptance, spendExtraVote } from "./shop"
const pv = (itemId: string, status: string, payload = {}) => ({ id: itemId + status, itemId, status, payload, price: 1, createdAt: "", userId: "u", seasonId: "s" }) as never

describe("shop tokens", () => {
    it("counts unspent tokens and remembers where an extra vote was spent", () => {
        const t = tokensFrom([pv("extra_vote", "active"), pv("extra_vote", "used", { ballot_id: "b1", category_id: "c1" }), pv("myoc_auto", "active"), pv("myoc_auto", "used")])
        expect(t).toEqual({ extraVote: 1, myocAuto: 1, extraVoteSpent: { b1: "c1" } })
    })
    it("spend and redeem call the right functions", async () => {
        const c = ok(null)
        await spendExtraVote("b1", "c1", c)
        await redeemAutoAcceptance("i1", c)
        expect(c.rpc).toHaveBeenNthCalledWith(1, "extra_vote_spend", { p_ballot: "b1", p_category: "c1" })
        expect(c.rpc).toHaveBeenNthCalledWith(2, "myoc_use_auto", { p_idea: "i1" })
    })
})
