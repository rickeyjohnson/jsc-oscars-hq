import { describe, expect, it } from "vitest"
import { DAILY_CAP, creditsForStreak } from "./earning"

describe("earning", () => {
    it("pays 1 on every multiple of 3", () => {
        expect([0, 1, 2, 3, 4, 6, 9].map(creditsForStreak)).toEqual([0, 0, 0, 1, 0, 1, 1])
    })
    it("caps games at 20 a day", () => expect(DAILY_CAP).toBe(20))
})
