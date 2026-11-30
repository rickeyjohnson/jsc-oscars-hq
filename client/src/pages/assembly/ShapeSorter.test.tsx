// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

import ShapeSorter from "./ShapeSorter"

afterEach(cleanup)
const renderIt = () => render(<MemoryRouter><ShapeSorter /></MemoryRouter>)
const SHAPES = ["circle", "square", "triangle", "star", "heart", "hexagon"]
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

describe("ShapeSorter", () => {
    it("anyone can play it, not only the Assembly", () => {
        renderIt()
        expect(screen.getByText("Fit each block into the hole with its shape.")).toBeTruthy()
    })

    it("a wrong hole leaves the block in the tray and says so", () => {
        renderIt()
        fireEvent.click(screen.getByRole("button", { name: "Star block" }))
        fireEvent.click(screen.getByRole("button", { name: "Circle hole" }))
        expect(screen.getByRole("status").textContent).toMatch(/That's a circle/)
        expect(screen.getByRole("button", { name: "Star block" })).toBeTruthy()
    })

    it("the right hole fills it, and fitting all six finishes the round", () => {
        renderIt()
        for (const s of SHAPES) {
            fireEvent.click(screen.getByRole("button", { name: `${cap(s)} block` }))
            fireEvent.click(screen.getByRole("button", { name: `${cap(s)} hole` }))
        }
        expect(screen.getByText("All fit!", { selector: "p.text-title-3" })).toBeTruthy()
        fireEvent.click(screen.getByRole("button", { name: "Play again" }))
        expect(screen.getByRole("button", { name: "Star block" })).toBeTruthy()
    })
})
