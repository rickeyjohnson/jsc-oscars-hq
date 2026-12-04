import { toCsvRow } from "./csv"
import { nomineeStats } from "./stats"
import type { Member, Nominee, ResultRow } from "../types"

/** One ballot's stats as CSV: Name, Wins, Noms, Win % (wins / noms, one decimal). Most wins first. Members only. */
export function buildStatsCsv(results: ResultRow[], nominees: Record<string, Nominee>, members: Pick<Member, "id" | "name">[]): string {
    const { members: byMember } = nomineeStats(results, nominees)
    const nameOf = new Map(members.map((m) => [m.id, m.name]))
    const rows = Object.entries(byMember)
        .map(([id, t]) => ({ name: nameOf.get(id) ?? "Unknown member", ...t }))
        .filter((r) => r.noms > 0)
        .sort((a, b) => b.wins - a.wins || b.noms - a.noms || a.name.localeCompare(b.name))
    const lines = rows.map((r) => toCsvRow([r.name, String(r.wins), String(r.noms), (Math.round((r.wins / r.noms) * 1000) / 10).toString()]))
    return [toCsvRow(["Name", "Wins", "Noms", "Win %"]), ...lines].join("\n") + "\n"
}

export const statsCsvFileName = (ballotName: string): string => {
    // eslint-disable-next-line no-control-regex
    const clean = ballotName.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").trim()
    return `${clean || "ballot"} stats.csv`
}
