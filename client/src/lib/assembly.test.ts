import { describe, expect, it } from "vitest"
import { isAssembly } from "./assembly"

describe("isAssembly", () => {
    it("is Dakarai and Anthony only, ignoring case and spacing", () => {
        expect(isAssembly("Dakarai")).toBe(true)
        expect(isAssembly(" anthony ")).toBe(true)
        expect(isAssembly("Rickey")).toBe(false)
        expect(isAssembly(null)).toBe(false)
        expect(isAssembly(undefined)).toBe(false)
    })
})
