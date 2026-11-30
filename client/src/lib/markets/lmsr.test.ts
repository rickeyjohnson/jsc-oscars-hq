import { describe, expect, it } from "vitest"
import { LIQ, cost, creditsForShares, prices, qForNewOutcome, qFromPrices, sharesForCredits } from "./lmsr"

const sum = (a: number[]) => a.reduce((t, v) => t + v, 0)

describe("lmsr", () => {
    it("equal q gives equal prices that sum to 1", () => {
        const p = prices([0, 0, 0])
        expect(sum(p)).toBeCloseTo(1, 9)
        expect(p[0]).toBeCloseTo(1 / 3, 9)
    })

    it("L is 40", () => expect(LIQ).toBe(40))

    it("buying 5 credits at 46/32/22 gives about 10.2 shares and lifts the price to about 52%", () => {
        const q = qFromPrices([0.46, 0.32, 0.22])
        const shares = sharesForCredits(q, 0, 5)
        expect(shares).toBeGreaterThan(10)
        expect(shares).toBeLessThan(10.5)
        const after = prices(q.map((v, i) => (i === 0 ? v + shares : v)))
        expect(after[0]).toBeGreaterThan(0.51)
        expect(after[0]).toBeLessThan(0.53)
    })

    it("selling the shares just bought returns the credits spent", () => {
        const q = qFromPrices([0.4, 0.35, 0.25])
        const shares = sharesForCredits(q, 1, 7)
        const q2 = q.map((v, i) => (i === 1 ? v + shares : v))
        expect(creditsForShares(q2, 1, shares)).toBeCloseTo(7, 6)
        expect(cost(q2) - cost(q)).toBeCloseTo(7, 6)
    })

    it("a new outcome added at 3% prices at 3% and everything still sums to 1", () => {
        const q = qFromPrices([0.5, 0.3, 0.2])
        const q2 = [...q, qForNewOutcome(q, 0.03)]
        const p = prices(q2)
        expect(p[3]).toBeCloseTo(0.03, 9)
        expect(sum(p)).toBeCloseTo(1, 9)
    })

    it("spending nothing buys nothing", () => {
        expect(sharesForCredits([0, 0, 0], 0, 0)).toBe(0)
    })
})
