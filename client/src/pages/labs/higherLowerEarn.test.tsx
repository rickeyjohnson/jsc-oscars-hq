// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"

const h = vi.hoisted(() => ({ earn: vi.fn() }))
vi.mock("../../api/shop", () => ({ earnHigherLower: (...a: unknown[]) => h.earn(...a) }))
vi.mock("../../api/members", () => ({ fetchMemberAvatars: async () => ({}) }))
vi.mock("../../lib/labs/higherLower", async (orig) => {
    const real = await orig<typeof import("../../lib/labs/higherLower")>()
    return { ...real, pickPair: () => ({ metric: { key: "wins", question: "Who has more wins?", fmt: (n: number) => String(n) }, a: "mA", b: "mB", va: 5, vb: 2 }), winnerSide: () => "a" }
})
import { Game } from "./HigherLowerLab"

const model = { members: [{ id: "mA", name: "Ann" }, { id: "mB", name: "Bo" }] } as never

describe("higher or lower earning", () => {
    beforeEach(() => {
        window.matchMedia = ((q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof window.matchMedia
        h.earn.mockReset().mockResolvedValue({ paid: 1 })
    })
    afterEach(cleanup)

    it("pays only when the streak reaches 3", async () => {
        render(<Game model={model} avatars={{}} />)
        for (let round = 1; round <= 3; round++) {
            fireEvent.click(screen.getByRole("button", { name: "Ann" }))
            if (round < 3) fireEvent.click(await screen.findByRole("button", { name: "Next" }))
        }
        expect(h.earn).toHaveBeenCalledTimes(1)
        expect(h.earn).toHaveBeenCalledWith(3)
        expect(await screen.findByText("Correct! +1 credit")).toBeTruthy()
    })

    it("a failed claim doesn't break the game", async () => {
        h.earn.mockRejectedValue(new Error("offline"))
        render(<Game model={model} avatars={{}} />)
        for (let round = 1; round <= 3; round++) {
            fireEvent.click(screen.getByRole("button", { name: "Ann" }))
            if (round < 3) fireEvent.click(await screen.findByRole("button", { name: "Next" }))
        }
        expect(await screen.findByText("Correct!")).toBeTruthy()
    })
})
