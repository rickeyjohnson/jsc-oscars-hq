// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"

const h = vi.hoisted(() => ({ spend: vi.fn() }))
vi.mock("../../api/shop", () => ({ spendExtraVote: (...a: unknown[]) => h.spend(...a) }))
import ExtraVoteButton from "./ExtraVoteButton"

afterEach(() => {
    cleanup()
    h.spend.mockReset()
})

describe("ExtraVoteButton", () => {
    it("spends the token on this category and tells the page", async () => {
        h.spend.mockResolvedValue(undefined)
        const onSpent = vi.fn()
        render(<ExtraVoteButton ballotId="b1" categoryId="c1" state="available" onSpent={onSpent} />)
        fireEvent.click(screen.getByRole("button", { name: "Use my extra vote here" }))
        await waitFor(() => expect(h.spend).toHaveBeenCalledWith("b1", "c1"))
        await waitFor(() => expect(onSpent).toHaveBeenCalled())
    })
    it("a refusal doesn't tell the page it was spent", async () => {
        h.spend.mockRejectedValue(new Error("That token works from next season, not this one."))
        const onSpent = vi.fn()
        render(<ExtraVoteButton ballotId="b1" categoryId="c1" state="available" onSpent={onSpent} />)
        fireEvent.click(screen.getByRole("button", { name: "Use my extra vote here" }))
        await waitFor(() => expect(h.spend).toHaveBeenCalled())
        expect(onSpent).not.toHaveBeenCalled()
    })
    it("shows it was used here, and nothing at all on the other categories", () => {
        const { rerender, container } = render(<ExtraVoteButton ballotId="b1" categoryId="c1" state="spent_here" onSpent={() => {}} />)
        expect(screen.getByText(/counts double/)).toBeTruthy()
        rerender(<ExtraVoteButton ballotId="b1" categoryId="c2" state="spent_elsewhere" onSpent={() => {}} />)
        expect(container.textContent).toBe("")
    })
})
