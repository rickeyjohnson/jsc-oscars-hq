import type { StatsModel } from "../statsLab"

/** One trophy on the shelf. Wins come from the stats; a name comes from an award the member added. */
export type Trophy = { key: string; semester: string; award: string | null; awardId: string | null; /** False while a claim waits for the committee. Missing = approved. */ verified?: boolean }
export type AwardRow = { id: string; member_id: string; semester: string; award: string; verified?: boolean }

export const PER_SHELF = 5

/**
 * Newest semester first. For each semester: its named awards first, then one unnamed trophy per remaining win.
 * An award added for a semester the stats do not cover (or beyond its win count) still gets its own trophy.
 */
export function buildShelf(model: StatsModel, memberId: string, awards: AwardRow[]): Trophy[] {
    const mine = awards.filter((a) => a.member_id === memberId)
    const out: Trophy[] = []
    const used = new Set<string>()
    const cells = model.cells[memberId] ?? []
    for (let k = model.sems.length - 1; k >= 0; k--) {
        const label = model.sems[k].label
        const wins = cells[k]?.wins ?? 0
        const named = mine.filter((a) => a.semester === label)
        named.forEach((a) => {
            used.add(a.id)
            out.push({ key: a.id, semester: label, award: a.award, awardId: a.id, verified: a.verified !== false })
        })
        // Wins counted from this app know their category: name the empty slots after it (skipping ones the member already named).
        const taken = new Set(named.map((a) => a.award.trim().toLowerCase()))
        const names = (model.wonNames?.[memberId]?.[label] ?? []).filter((n) => !taken.has(n.trim().toLowerCase()))
        for (let i = 0; i < Math.max(0, wins - named.length); i++) out.push({ key: `${label}-${i}`, semester: label, award: names[i] ?? null, awardId: null })
    }
    for (const a of mine) if (!used.has(a.id)) out.push({ key: a.id, semester: a.semester, award: a.award, awardId: a.id, verified: a.verified !== false })
    return out
}

export const chunk = <T,>(list: T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size))

/** A group win is named with its group: "Best Duo (with Sam)", "(group of 5)", or a team like "(JSC HQ)". */
export const isGroupAward = (award: string): boolean => /\((with .+|group of \d+|JSC HQ|The Clapp|The Assembly|JSamp Collective)\)\s*$/i.test(award)

/** The shelf as plain text to paste in a message: a title, the totals, then each semester (newest first) with its awards as bullets. */
export function shelfText(trophies: Trophy[], name?: string): string {
    const named = trophies.filter((t): t is Trophy & { award: string } => t.award !== null)
    if (named.length === 0) return ""
    const group = named.filter((t) => isGroupAward(t.award)).length
    const solo = named.length - group
    const bySem = new Map<string, string[]>()
    for (const t of named) bySem.set(t.semester, [...(bySem.get(t.semester) ?? []), t.verified === false ? `${t.award} (pending)` : t.award])
    const lines = [`${name ? `${name}'s` : "My"} JSC Oscars trophies`, `${named.length} total · ${solo} solo · ${group} group`]
    for (const [sem, list] of bySem) lines.push("", `${sem} (${list.length})`, ...list.map((a) => `• ${a}`))
    return lines.join("\n")
}
