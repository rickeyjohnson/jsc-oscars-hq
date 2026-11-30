import { describe, expect, it } from "vitest"
import { seedPrices } from "./seed"
import type { Nominee } from "../../types"

const nom = (id: string, member_ids: string[]): Nominee => ({ id, display_name: id, type: "person", member_ids })
const row = (member_id: string, noms: number, wins: number) => ({ season_label: "S", season_order: 1, member_id, noms, wins })
const sum = (a: number[]) => a.reduce((t, v) => t + v, 0)

describe("seedPrices", () => {
    it("three members at 31/22/12 percent start near 41/34/26", () => {
        const p = seedPrices([nom("a", ["a"]), nom("b", ["b"]), nom("c", ["c"])], [row("a", 100, 31), row("b", 100, 22), row("c", 100, 12)])
        expect(Math.round(p[0] * 100)).toBe(41)
        expect(Math.round(p[1] * 100)).toBe(34)
        expect(Math.round(p[2] * 100)).toBe(26)
        expect(sum(p)).toBeCloseTo(1, 9)
    })

    it("a group averages its members' win rates", () => {
        const past = [row("a", 100, 40), row("b", 100, 20), row("c", 100, 30)]
        const p = seedPrices([nom("g", ["a", "b"]), nom("c", ["c"])], past)
        expect(p[0]).toBeCloseTo(p[1], 6) // group of 40% and 20% = 30%, same as c
    })

    it("a non-member nominee gets the league average and never errors", () => {
        const p = seedPrices([nom("a", ["a"]), nom("orange banana", [])], [row("a", 100, 30), row("b", 100, 10)])
        expect(p).toHaveLength(2)
        expect(p[1]).toBeGreaterThan(0.05)
        expect(sum(p)).toBeCloseTo(1, 9)
    })

    it("no data at all gives an even split", () => {
        const p = seedPrices([nom("a", ["a"]), nom("b", []), nom("c", [])], [])
        p.forEach((v) => expect(v).toBeCloseTo(1 / 3, 9))
    })
})
