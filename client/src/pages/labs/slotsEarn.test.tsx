// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

const h = vi.hoisted(() => ({ spin: vi.fn() }))
vi.mock("../../api/members", () => ({
    fetchMembers: async () => ["Rickey", "Kadin", "Micah"].map((name, i) => ({ id: `m${i}`, name, user_id: null })),
    fetchMemberAvatars: async () => ({}),
}))
vi.mock("../../api/shop", () => ({ spinSlots: (...a: unknown[]) => h.spin(...a) }))
import SlotsLab from "./SlotsLab"

describe("SlotsLab earning", () => {
    beforeEach(() => {
        window.matchMedia = ((q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof window.matchMedia
    })
    afterEach(cleanup)

    it("lands on the server's faces and shows the credits a jackpot paid", async () => {
        h.spin.mockResolvedValue({ faces: [1, 1, 1], outcome: "jackpot", paid: 2 })
        render(<MemoryRouter><SlotsLab /></MemoryRouter>)
        const spin = await screen.findByRole("button", { name: "Spin" })
        await vi.waitFor(() => expect((spin as HTMLButtonElement).disabled).toBe(false))
        fireEvent.click(spin)
        expect(await screen.findByText(/JACKPOT! Kadin x3 \+2 credits/)).toBeTruthy()
        expect(h.spin).toHaveBeenCalledWith(3)
    })

    it("still plays, with no payout, when the server can't be reached", async () => {
        h.spin.mockRejectedValue(new Error("offline"))
        render(<MemoryRouter><SlotsLab /></MemoryRouter>)
        const spin = await screen.findByRole("button", { name: "Spin" })
        await vi.waitFor(() => expect((spin as HTMLButtonElement).disabled).toBe(false))
        fireEvent.click(spin)
        await vi.waitFor(() => expect(screen.queryByText("Spinning…")).toBeNull())
        expect(screen.queryByText(/credits/, { selector: "p[aria-live]" })).toBeNull()
    })
})
