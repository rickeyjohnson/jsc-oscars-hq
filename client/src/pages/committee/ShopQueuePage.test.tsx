// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

const h = vi.hoisted(() => ({ queue: [] as unknown[], review: vi.fn(), redeem: vi.fn() }))
vi.mock("../../api/shop", () => ({ fetchQueue: async () => h.queue, reviewPurchase: (...a: unknown[]) => h.review(...a), redeemTicket: (...a: unknown[]) => h.redeem(...a) }))
vi.mock("../../api/members", () => ({ fetchMembers: async () => [{ id: "m1", name: "Kadin", user_id: "u1" }] }))
import ShopQueuePage from "./ShopQueuePage"

const row = (o: object) => ({ id: "p1", itemId: "asterisk", status: "pending", payload: { text: "*rigged" }, price: 60, createdAt: "", userId: "u1", seasonId: "s", ...o })
const show = () => render(<MemoryRouter><ShopQueuePage /></MemoryRouter>)

describe("ShopQueuePage", () => {
    beforeEach(() => {
        h.queue = [row({}), row({ id: "p2", itemId: "speech_ticket", status: "active", payload: {} })]
        h.review.mockReset().mockResolvedValue(undefined)
        h.redeem.mockReset().mockResolvedValue(undefined)
    })
    afterEach(cleanup)

    it("lists what to approve with what the buyer wrote, and the tickets to redeem", async () => {
        show()
        expect(await screen.findByText("*rigged")).toBeTruthy()
        expect(screen.getByText("Speech tickets")).toBeTruthy()
    })
    it("Approve and Turn down call review and remove the row", async () => {
        show()
        fireEvent.click(await screen.findByRole("button", { name: "Approve" }))
        await waitFor(() => expect(h.review).toHaveBeenCalledWith("p1", true))
        await waitFor(() => expect(screen.queryByText("*rigged")).toBeNull())
    })
    it("Turn down sends false", async () => {
        show()
        fireEvent.click(await screen.findByRole("button", { name: "Turn down" }))
        await waitFor(() => expect(h.review).toHaveBeenCalledWith("p1", false))
    })
    it("Redeem calls redeemTicket", async () => {
        show()
        fireEvent.click(await screen.findByRole("button", { name: "Redeem" }))
        await waitFor(() => expect(h.redeem).toHaveBeenCalledWith("p2"))
    })
})
