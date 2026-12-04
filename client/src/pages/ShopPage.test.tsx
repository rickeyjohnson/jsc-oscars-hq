// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

const h = vi.hoisted(() => ({ released: false as boolean, balance: 100, buy: vi.fn() }))
vi.mock("../context/UserContenxt", () => ({ useUserData: () => ({ profile: { user_id: "u1", is_committee: false }, member: { id: "m1" } }) }))
vi.mock("../api/ballots", () => ({ fetchCurrentSeason: async () => ({ id: "s1", name: "Fall 2026", results_released_at: h.released ? "2026-12-04T00:00:00Z" : null }) }))
vi.mock("../api/members", () => ({ fetchMembers: async () => [{ id: "m2", name: "Kadin", user_id: null }] }))
vi.mock("../api/results", () => ({ fetchSeasonResults: async () => ({ categories: [], results: {} }) }))
vi.mock("../api/markets", () => ({ fetchBalance: async () => h.balance }))
vi.mock("../api/shop", () => ({ buy: (...a: unknown[]) => h.buy(...a), fetchMyPurchases: async () => [] }))
import ShopPage from "./ShopPage"

const renderPage = () => render(<MemoryRouter><ShopPage /></MemoryRouter>)

describe("ShopPage", () => {
    beforeEach(() => {
        h.released = false
        h.balance = 100
        h.buy.mockReset().mockResolvedValue("p1")
    })
    afterEach(cleanup)

    it("shows the balance and the items with prices", async () => {
        renderPage()
        expect(await screen.findByText("Larry refill")).toBeTruthy()
        expect(screen.getByText("100")).toBeTruthy()
        expect(screen.getByText("500")).toBeTruthy()
    })

    it("an after-reveal item is disabled before the reveal", async () => {
        renderPage()
        await screen.findByText("Victory lap")
        const btns = screen.getAllByRole("button", { name: "Opens after the reveal" }) as HTMLButtonElement[]
        expect(btns.length).toBeGreaterThan(0)
        expect(btns.every((b) => b.disabled)).toBe(true)
    })

    it("an item you can't afford is disabled", async () => {
        h.balance = 10
        renderPage()
        await screen.findByText("Avatar ring")
        const poor = screen.getAllByRole("button", { name: "Not enough credits" }) as HTMLButtonElement[]
        expect(poor.every((b) => b.disabled)).toBe(true)
    })

    it("buying a one-tap item calls buy and asks for nothing else", async () => {
        renderPage()
        await screen.findByText("Larry refill")
        fireEvent.click(screen.getAllByRole("button", { name: "Buy" })[0])
        fireEvent.click(await screen.findByRole("button", { name: "Buy for 15" }))
        await waitFor(() => expect(h.buy).toHaveBeenCalledWith("larry_refill", {}))
    })

    it("a failed buy shows the message and stays open", async () => {
        h.buy.mockRejectedValue(new Error("You don't have enough credits for that."))
        renderPage()
        await screen.findByText("Larry refill")
        fireEvent.click(screen.getAllByRole("button", { name: "Buy" })[0])
        fireEvent.click(await screen.findByRole("button", { name: "Buy for 15" }))
        expect(await screen.findByText("You don't have enough credits for that.")).toBeTruthy()
    })

    it("an item with choices won't buy until they are filled in", async () => {
        renderPage()
        await screen.findByText("Avatar ring")
        fireEvent.click(screen.getAllByRole("button", { name: "Buy" })[1])
        fireEvent.click(await screen.findByRole("button", { name: "Buy for 25" }))
        expect(await screen.findByText(/ring color/i, { selector: "p" })).toBeTruthy()
        expect(h.buy).not.toHaveBeenCalled()
    })
})
