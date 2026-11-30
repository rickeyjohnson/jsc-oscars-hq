import type { Nominee } from "../../types"
import type { PastStatRow } from "../pastStats"

const FLOOR = 0.05
const CAP = 0.9

/** Starting price for each nominee: half an even split, half their all-time win rate.
 *  A group averages its members' rates; a nominee with no members or no history gets the league average. */
export function seedPrices(nominees: Nominee[], past: PastStatRow[]): number[] {
    const n = nominees.length
    if (n === 0) return []
    const byMember = new Map<string, { noms: number; wins: number }>()
    let allNoms = 0
    let allWins = 0
    for (const r of past) {
        const m = byMember.get(r.member_id) ?? { noms: 0, wins: 0 }
        m.noms += r.noms
        m.wins += r.wins
        byMember.set(r.member_id, m)
        allNoms += r.noms
        allWins += r.wins
    }
    const league = allNoms > 0 ? allWins / allNoms : 0
    const rates = nominees.map((nom) => {
        const rs = nom.member_ids.map((id) => byMember.get(id)).filter((m): m is { noms: number; wins: number } => !!m && m.noms > 0).map((m) => m.wins / m.noms)
        return rs.length > 0 ? rs.reduce((t, v) => t + v, 0) / rs.length : league
    })
    const total = rates.reduce((t, v) => t + v, 0)
    const raw = rates.map((r) => 0.5 / n + 0.5 * (total > 0 ? r / total : 1 / n))
    const clamped = raw.map((v) => Math.min(CAP, Math.max(FLOOR, v)))
    const sum = clamped.reduce((t, v) => t + v, 0)
    return clamped.map((v) => v / sum)
}
