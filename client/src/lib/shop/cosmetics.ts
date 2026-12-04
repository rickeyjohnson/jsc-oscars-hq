import { useSyncExternalStore } from "react"
import { supabase } from "../../supabaseClient"

// Literal strings so Tailwind's scanner sees every class. Colors match the pebbles; gold is the shop's top ring.
const BASE = "ring-[3px] ring-offset-2 ring-offset-bg"
const RING: Record<string, string> = {
    sky: `${BASE} ring-pebble-sky`,
    tangerine: `${BASE} ring-pebble-tangerine`,
    lime: `${BASE} ring-pebble-lime`,
    grape: `${BASE} ring-pebble-grape`,
    strawberry: `${BASE} ring-pebble-strawberry`,
    cherry: `${BASE} ring-pebble-cherry`,
    gold: `${BASE} ring-gold`,
}

/** The classes for a bought ring color, or null for anything unknown. */
export const ringClass = (color: string | null | undefined): string | null => (color && Object.hasOwn(RING, color) ? RING[color] : null)

export type Cosmetic = { ring: string | null; flair: string | null }
type Row = { member_id: string; name: string; ring: string | null; flair: string | null }

let byId: Record<string, Cosmetic> = {}
let byName: Record<string, Cosmetic> = {}
let version = 0
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
    listeners.add(l)
    return () => listeners.delete(l)
}
const snapshot = () => version

/** Fill the store from rows (tests and the loader both use this). */
export function setCosmetics(rows: Row[]): void {
    byId = {}
    byName = {}
    for (const r of rows) {
        const c = { ring: ringClass(r.ring) ? r.ring : null, flair: r.flair ? String(r.flair).slice(0, 60) : null }
        if (!c.ring && !c.flair) continue
        byId[r.member_id] = c
        byName[r.name.toLowerCase()] = c
    }
    version++
    listeners.forEach((l) => l())
}

/** Load everyone's cosmetics once; a failure just means nobody shows any. */
export async function loadCosmetics(): Promise<void> {
    try {
        const { data, error } = await (supabase as unknown as { rpc: (f: string) => PromiseLike<{ data: unknown; error: unknown }> }).rpc("member_cosmetics")
        if (error) return
        setCosmetics((data ?? []) as Row[])
    } catch {
        // cosmetics are decoration: ignore
    }
}

export const cosmeticFor = (who: { memberId?: string; name?: string }): Cosmetic | null =>
    (who.memberId ? byId[who.memberId] : undefined) ?? (who.name ? byName[who.name.toLowerCase()] : undefined) ?? null

/** Re-renders when cosmetics load. */
export function useCosmetic(who: { memberId?: string; name?: string }): Cosmetic | null {
    useSyncExternalStore(subscribe, snapshot, snapshot)
    return cosmeticFor(who)
}
