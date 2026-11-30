import { describe, expect, it, vi } from "vitest"
import { buildMarkets, createLine, friendlyMarketError, trade } from "./markets"

describe("markets api", () => {
    it("builds a market with a price history per outcome from its trades", () => {
        const [m] = buildMarkets({
            markets: [{ id: "m1", category_id: "c1", status: "open" }],
            categories: [{ id: "c1", name: "Best Room" }],
            outcomes: [
                { id: "o1", market_id: "m1", nominee_id: "n1", q: 40 * Math.log(1.5) },
                { id: "o2", market_id: "m1", nominee_id: "n2", q: 0 },
            ],
            nominees: [
                { id: "n1", display_name: "Rickey" },
                { id: "n2", display_name: "Kadin" },
            ],
            trades: [{ market_id: "m1", outcome_id: "o1", shares: 40 * Math.log(1.5), created_at: "2026-12-01T10:00:00Z" }],
            positions: [{ outcome_id: "o1", shares: 4.5 }],
        })
        expect(m.title).toBe("Best Room")
        expect(m.outcomes.map((o) => o.name)).toEqual(["Rickey", "Kadin"])
        expect(m.myShares.o1).toBe(4.5)
        // rewinding the one trade gives the starting 50/50; the trade then moves outcome 1 to 60%
        expect(m.history.at(-1)).toEqual([60, 40])
        expect(m.outcomes[0].price).toBeCloseTo(0.6, 6)
        expect(m.history[0]).toEqual([50, 50])
    })

    it("turns database errors into plain words", () => {
        expect(friendlyMarketError("trading closed")).toMatch(/closed/i)
        expect(friendlyMarketError("submit your ballot to trade")).toMatch(/submit your ballot/i)
        expect(friendlyMarketError("not enough credits")).toMatch(/credits/i)
        expect(friendlyMarketError("weird")).toBe("Couldn't complete that. Try again.")
    })

    it("trade throws the friendly message when the database refuses", async () => {
        const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: "trading closed" } }) }
        await expect(trade("o1", "buy", 5, client)).rejects.toThrow(/closed/i)
        expect(client.rpc).toHaveBeenCalledWith("market_trade", { p_outcome: "o1", p_side: "buy", p_amount: 5 })
    })

    it("builds a line market with Over and Under outcomes and its line", () => {
        const [m] = buildMarkets({
            markets: [{ id: "m2", category_id: "c1", status: "open", kind: "line", title: "Rickey's vote share in Best Room", metric: "share", line_value: 40 }],
            categories: [{ id: "c1", name: "Best Room" }],
            outcomes: [
                { id: "a", market_id: "m2", nominee_id: null, side: "over", q: 0 },
                { id: "b", market_id: "m2", nominee_id: null, side: "under", q: 0 },
            ],
            nominees: [],
            trades: [],
            positions: [],
        })
        expect(m.kind).toBe("line")
        expect(m.title).toBe("Rickey's vote share in Best Room")
        expect(m.lineValue).toBe(40)
        expect(m.outcomes.map((o) => o.name)).toEqual(["Over", "Under"])
        expect(m.outcomes[0].price).toBeCloseTo(0.5, 6)
    })

    it("createLine sends the type, subject and number and maps errors", async () => {
        const client = { rpc: vi.fn().mockResolvedValue({ data: "m9", error: null }) }
        await expect(createLine({ metric: "share", categoryId: "c1", nomineeId: "n1", line: 40 }, client)).resolves.toBe("m9")
        expect(client.rpc).toHaveBeenCalledWith("market_create_line", { p_metric: "share", p_category: "c1", p_nominee: "n1", p_member: null, p_line: 40 })
        const bad = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: "that line already exists" } }) }
        await expect(createLine({ metric: "wins", memberId: "m1", line: 1.5 }, bad)).rejects.toThrow(/already/i)
    })
})
