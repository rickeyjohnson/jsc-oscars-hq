import { describe, expect, it } from "vitest"
import { SHAPES, makeRound, tryFit } from "./shapeSorter"

const seeded = (seed: number) => () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
}

describe("shape sorter", () => {
    it("a piece only fits the hole with its own shape", () => {
        expect(tryFit("star", "star")).toBe(true)
        expect(tryFit("star", "circle")).toBe(false)
        expect(tryFit("star", null)).toBe(false)
    })
    it("a round has one hole and one piece for every shape", () => {
        const r = makeRound(seeded(7))
        expect([...r.holes].sort()).toEqual([...SHAPES].sort())
        expect(r.pieces.map((p) => p.shape).sort()).toEqual([...SHAPES].sort())
        expect(new Set(r.pieces.map((p) => p.id)).size).toBe(SHAPES.length)
    })
    it("different seeds shuffle the holes and pieces differently", () => {
        const a = makeRound(seeded(1))
        const b = makeRound(seeded(99))
        expect(a.holes.join() + a.pieces.map((p) => p.shape).join()).not.toBe(b.holes.join() + b.pieces.map((p) => p.shape).join())
    })
})
