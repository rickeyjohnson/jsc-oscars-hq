import { describe, expect, it } from "vitest"
import { candidates, votesFromCounts } from "./nominees"

describe("live nominees", () => {
    it("turns counts into that many votes", () => {
        const v = votesFromCounts([{ id: "a", count: 2 }, { id: "b", count: 0 }, { id: "c", count: 1 }])
        expect(v.map((x) => x.nominee)).toEqual(["a", "a", "c"])
        expect(new Set(v.map((x) => x.voter)).size).toBe(3)
    })
    it("leaves out you and unclaimed members, or lists the preset options", () => {
        const members = [{ id: "1", name: "A", user_id: "u1" }, { id: "2", name: "B", user_id: "u2" }, { id: "3", name: "C", user_id: null }]
        expect(candidates("everyone", members, [], "1", {}).map((m) => m.name)).toEqual(["B"])
        expect(candidates("group", members, [], "2", {}).map((m) => m.name)).toEqual(["A"])
        expect(candidates("preset", members, [{ id: "o1", name: "Sushi" }], "1", {})).toEqual([{ id: "o1", name: "Sushi" }])
    })
})
