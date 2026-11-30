// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

const h = vi.hoisted(() => ({ subs: {} as Record<string, string>, markets: [] as unknown[] }))
vi.mock("../context/UserContenxt", () => ({ useUserData: () => ({ profile: { user_id: "u1", is_committee: false }, member: { id: "m1" } }) }))
vi.mock("../api/ballots", () => ({
    fetchCurrentSeason: async () => ({ id: "s1", name: "Fall 2026", ceremony_at: "2099-01-01T00:00:00Z", location: null, results_released_at: null }),
    fetchBallotSummaries: async () => [{ id: "b1", season_id: "s1", round: "main", status: "open", opens_at: "2020-01-01T00:00:00Z", closes_at: "2099-01-01T00:00:00Z", name: "Main", category_count: 1, my_vote_count: 1 }],
    fetchBallotDetail: async () => ({
        id: "b1",
        categories: [{ id: "c1", name: "Best Room", nominees: ["Rickey", "Kadin", "Dakarai", "Micah"].map((n) => ({ id: n, display_name: n, type: "person", member_ids: [] })) }],
    }),
}))
vi.mock("../api/members", () => ({ fetchMembers: async () => [{ id: "m1", name: "Kadin", user_id: null }] }))
vi.mock("../api/submissions", () => ({ listMySubmissions: async () => h.subs }))
vi.mock("../api/pastStats", () => ({ fetchPastStats: async () => ({ available: false }) }))
vi.mock("../api/markets", () => ({
    fetchMarkets: async () => h.markets,
    fetchBalance: async () => 100,
    fetchLeaderboard: async () => [],
    addCategory: vi.fn(),
    addOutcome: vi.fn(),
    removeMarket: vi.fn(),
    settleMarkets: vi.fn(),
    trade: vi.fn(),
    createLine: vi.fn(),
}))
import MarketsPage from "./MarketsPage"

const market = {
    id: "m1",
    categoryId: "c1",
    title: "Best Room",
    status: "open",
    history: [[34, 33, 33]],
    myShares: {},
    outcomes: ["Rickey", "Kadin", "Dakarai"].map((n, i) => ({ outcomeId: `o${i}`, nomineeId: n, name: n, q: 0, price: 1 / 3 })),
}

beforeEach(() => {
    h.subs = {}
    h.markets = []
})
afterEach(cleanup)
const renderPage = () => render(<MemoryRouter><MarketsPage /></MemoryRouter>)

describe("MarketsPage", () => {
    it("asks you to submit your ballot before trading", async () => {
        h.markets = [market]
        renderPage()
        expect(await screen.findByText("Submit your ballot to trade")).toBeTruthy()
        expect(screen.queryByRole("button", { name: "Trade" })).toBeNull()
    })

    it("after submitting, a trade panel shows how many shares credits buy", async () => {
        h.subs = { b1: "2026-12-01T00:00:00Z" }
        h.markets = [market]
        renderPage()
        fireEvent.click((await screen.findAllByRole("button", { name: "Trade" }))[0])
        expect(await screen.findByText(/5 credits gets you [\d.]+ shares/)).toBeTruthy()
    })

    it("Create category stays disabled until a category and exactly 3 nominees are chosen", async () => {
        h.subs = { b1: "2026-12-01T00:00:00Z" }
        renderPage()
        fireEvent.click(await screen.findByRole("button", { name: "Add a category" }))
        const create = screen.getByRole("button", { name: "Create category" }) as HTMLButtonElement
        expect(create.disabled).toBe(true)
        fireEvent.change(screen.getByRole("combobox"), { target: { value: "c1" } })
        for (const n of ["Rickey", "Kadin"]) fireEvent.click(screen.getByRole("button", { name: n }))
        expect(create.disabled).toBe(true)
        fireEvent.click(screen.getByRole("button", { name: "Dakarai" }))
        await waitFor(() => expect(create.disabled).toBe(false))
    })

    it("the Over/under tab lists lines and Post line stays disabled until the line is filled in", async () => {
        h.subs = { b1: "2026-12-01T00:00:00Z" }
        h.markets = [{ id: "l1", kind: "line", metric: "share", lineValue: 40, categoryId: "c1", title: "Rickey's vote share in Best Room", status: "open", history: [[50, 50]], myShares: {}, outcomes: [{ outcomeId: "a", nomineeId: null, name: "Over", q: 0, price: 0.5 }, { outcomeId: "b", nomineeId: null, name: "Under", q: 0, price: 0.5 }] }]
        renderPage()
        fireEvent.click(await screen.findByRole("tab", { name: "Over/under" }))
        expect(await screen.findByText("Rickey's vote share in Best Room")).toBeTruthy()
        expect(screen.getByText(/Line 40%/)).toBeTruthy()
        fireEvent.click(screen.getByRole("button", { name: "Make a line" }))
        const post = screen.getByRole("button", { name: "Post line" }) as HTMLButtonElement
        expect(post.disabled).toBe(true)
        fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: "c1" } })
        fireEvent.change(screen.getAllByRole("combobox")[1], { target: { value: "Rickey" } })
        await waitFor(() => expect(post.disabled).toBe(false))
    })
})
