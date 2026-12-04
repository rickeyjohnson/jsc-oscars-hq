import type { ShopItemId } from "./catalog"

export type Option = { value: string; label: string }
export type Field = { key: string; label: string; kind: "text" | "select"; options?: Option[]; placeholder?: string; optional?: boolean; max?: number }
export type FormCtx = { categories: Option[]; won: Option[]; members: Option[] }

export const RING_COLORS: Option[] = [
    { value: "sky", label: "Sky" },
    { value: "tangerine", label: "Tangerine" },
    { value: "lime", label: "Lime" },
    { value: "grape", label: "Grape" },
    { value: "strawberry", label: "Strawberry" },
    { value: "cherry", label: "Cherry" },
    { value: "gold", label: "Gold" },
]
export const FLAIR_PRESETS = ["The Snub", "Mr. Popular", "Fan Favorite", "Dark Horse", "Perennial Nominee", "Trophy Hoarder", "Voted Most Likely", "Slot Legend"]

/** The inputs an item needs before it can be bought. No fields means one tap buys it. */
export function fieldsFor(id: ShopItemId, ctx: FormCtx): Field[] {
    switch (id) {
        case "avatar_ring":
            return [{ key: "color", label: "Ring color", kind: "select", options: RING_COLORS }]
        case "name_flair":
            return [
                { key: "preset", label: "Pick a title", kind: "select", options: FLAIR_PRESETS.map((p) => ({ value: p, label: p })), optional: true },
                { key: "text", label: "Or type your own (the committee approves it)", kind: "text", max: 24, optional: true },
            ]
        case "victory_lap":
            return [{ key: "category_id", label: "Which win?", kind: "select", options: ctx.won }]
        case "hot_take":
            return [{ key: "question", label: "Your yes or no question", kind: "text", max: 120, placeholder: "Did Rickey deserve Best Room?" }]
        case "asterisk":
            return [
                { key: "category_id", label: "Which result?", kind: "select", options: ctx.categories },
                { key: "text", label: "Footnote", kind: "text", max: 80, placeholder: "*rigged" },
            ]
        case "name_award":
            return [
                { key: "title", label: "Award name", kind: "text", max: 60, placeholder: "Best Snack Brought" },
                { key: "recipient_member_id", label: "Winner", kind: "select", options: ctx.members },
                { key: "reason", label: "Why they won", kind: "text", max: 120, optional: true },
            ]
        default:
            return []
    }
}

export type Built = { ok: true; payload: Record<string, unknown> } | { ok: false; error: string }

export function buildPayload(id: ShopItemId, values: Record<string, string>, ctx: FormCtx): Built {
    const fields = fieldsFor(id, ctx)
    const clean: Record<string, string> = {}
    for (const f of fields) {
        const v = (values[f.key] ?? "").trim()
        if (!v && !f.optional) return { ok: false, error: `Fill in: ${f.label.toLowerCase()}.` }
        if (f.max && v.length > f.max) return { ok: false, error: `${f.label} is too long.` }
        if (f.kind === "select" && v && f.options && !f.options.some((o) => o.value === v)) return { ok: false, error: `Pick one for: ${f.label.toLowerCase()}.` }
        if (v) clean[f.key] = v
    }
    if (id === "name_flair") {
        if (clean.text) return { ok: true, payload: { text: clean.text, custom: true } }
        if (clean.preset) return { ok: true, payload: { text: clean.preset, custom: false } }
        return { ok: false, error: "Pick a title or type your own." }
    }
    return { ok: true, payload: clean }
}
