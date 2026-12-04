// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

const h = vi.hoisted(() => ({ rows: [] as unknown[] }))
vi.mock("../../context/UserContenxt", () => ({ useUserData: () => ({ profile: { user_id: "u1" } }) }))
vi.mock("../../api/shop", () => ({ fetchMyPurchases: async () => h.rows }))
import Tickets from "./Tickets"
import { ticketCode } from "../../lib/shop/tickets"

const t = (id: string, status: string) => ({ id, itemId: "speech_ticket", status, payload: {}, price: 80, createdAt: "", userId: "u1", seasonId: "s" })
afterEach(cleanup)

describe("Tickets", () => {
    it("a ticket shows its code and that it is ready", async () => {
        h.rows = [t("abcdef12-0000", "active"), { ...t("zzz", "active"), itemId: "avatar_ring" }]
        render(<MemoryRouter><Tickets /></MemoryRouter>)
        expect(await screen.findByText("ABCDEF")).toBeTruthy()
        expect(screen.getByText(/Show this to the committee/)).toBeTruthy()
    })
    it("a redeemed ticket says so", async () => {
        h.rows = [t("abcdef12-0000", "redeemed")]
        render(<MemoryRouter><Tickets /></MemoryRouter>)
        expect(await screen.findByText("Redeemed", { selector: "p" })).toBeTruthy()
    })
    it("no tickets shows the empty state", async () => {
        h.rows = []
        render(<MemoryRouter><Tickets /></MemoryRouter>)
        expect(await screen.findByText("No tickets yet")).toBeTruthy()
    })
    it("code is the first 6 characters of the id, upper-case", () => expect(ticketCode({ id: "ab-cd-ef-12" })).toBe("ABCDEF"))
})
