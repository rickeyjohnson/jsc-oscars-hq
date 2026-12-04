// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"

const h = vi.hoisted(() => ({ redeem: vi.fn() }))
vi.mock("../../api/shop", () => ({ redeemAutoAcceptance: (...a: unknown[]) => h.redeem(...a) }))
import AutoAcceptButton from "./AutoAcceptButton"

afterEach(() => {
    cleanup()
    h.redeem.mockReset()
})

describe("AutoAcceptButton", () => {
    it("auto accepts the idea and refreshes", async () => {
        h.redeem.mockResolvedValue(undefined)
        const onDone = vi.fn()
        render(<AutoAcceptButton ideaId="i1" ideaName="Best Snack" onDone={onDone} />)
        fireEvent.click(screen.getByRole("button", { name: "Auto accept Best Snack" }))
        await waitFor(() => expect(h.redeem).toHaveBeenCalledWith("i1"))
        await waitFor(() => expect(onDone).toHaveBeenCalled())
    })
    it("a refusal leaves the idea alone", async () => {
        h.redeem.mockRejectedValue(new Error("nope"))
        const onDone = vi.fn()
        render(<AutoAcceptButton ideaId="i1" ideaName="Best Snack" onDone={onDone} />)
        fireEvent.click(screen.getByRole("button", { name: "Auto accept Best Snack" }))
        await waitFor(() => expect(h.redeem).toHaveBeenCalled())
        expect(onDone).not.toHaveBeenCalled()
    })
})
