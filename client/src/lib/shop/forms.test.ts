import { describe, expect, it } from "vitest"
import { buildPayload, fieldsFor } from "./forms"

const ctx = { categories: [{ value: "c1", label: "Best Room" }], won: [{ value: "c1", label: "Best Room" }], members: [{ value: "m1", label: "Kadin" }] }

describe("shop forms", () => {
    it("items with nothing to choose have no fields", () => {
        expect(fieldsFor("larry_refill", ctx)).toEqual([])
        expect(fieldsFor("speech_ticket", ctx)).toEqual([])
    })
    it("a ring needs one of the allowed colors", () => {
        expect(buildPayload("avatar_ring", { color: "gold" }, ctx)).toEqual({ ok: true, payload: { color: "gold" } })
        expect(buildPayload("avatar_ring", { color: "neon" }, ctx).ok).toBe(false)
    })
    it("a flair preset is not custom, typed text is", () => {
        expect(buildPayload("name_flair", { preset: "The Snub" }, ctx)).toEqual({ ok: true, payload: { text: "The Snub", custom: false } })
        expect(buildPayload("name_flair", { text: "Big Cheese" }, ctx)).toEqual({ ok: true, payload: { text: "Big Cheese", custom: true } })
        expect(buildPayload("name_flair", {}, ctx).ok).toBe(false)
    })
    it("an asterisk needs a result and a short footnote", () => {
        expect(buildPayload("asterisk", { category_id: "c1", text: "*rigged" }, ctx)).toEqual({ ok: true, payload: { category_id: "c1", text: "*rigged" } })
        expect(buildPayload("asterisk", { category_id: "c1", text: "x".repeat(81) }, ctx).ok).toBe(false)
        expect(buildPayload("asterisk", { text: "*rigged" }, ctx).ok).toBe(false)
    })
    it("a named award needs a title and a real member, the reason is optional", () => {
        expect(buildPayload("name_award", { title: "Best Snack", recipient_member_id: "m1" }, ctx)).toEqual({ ok: true, payload: { title: "Best Snack", recipient_member_id: "m1" } })
        expect(buildPayload("name_award", { title: "Best Snack", recipient_member_id: "zzz" }, ctx).ok).toBe(false)
    })
})
