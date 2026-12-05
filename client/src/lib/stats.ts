import type { Nominee, ResultRow } from "../types"

export type Tally = { wins: number; noms: number }

/** Results that count toward stats: everything except categories of a practice ballot (in_stats === false). */
export const statsResults = (results: ResultRow[], categories: { id: string; in_stats?: boolean }[]): ResultRow[] => {
  const skip = new Set(categories.filter((c) => c.in_stats === false).map((c) => c.id))
  return skip.size === 0 ? results : results.filter((r) => !skip.has(r.category_id))
}

export function nomineeStats(
  results: ResultRow[],
  nominees: Record<string, Nominee>,
): { members: Record<string, Tally>; others: Record<string, Tally> } {
  const members: Record<string, Tally> = {}
  const others: Record<string, Tally> = {}
  const bump = (bucket: Record<string, Tally>, key: string, field: keyof Tally) => {
    bucket[key] ??= { wins: 0, noms: 0 }
    bucket[key][field] += 1
  }
  for (const row of results) {
    const nomMembers = new Set<string>()
    const winMembers = new Set<string>()
    const nomOthers = new Set<string>()
    const winOthers = new Set<string>()
    const ids = new Set(row.nominee_ids)
    if (row.winner_nominee_id) ids.add(row.winner_nominee_id)
    for (const id of ids) {
      const nominee = nominees[id]
      if (!nominee) continue
      const isWinner = id === row.winner_nominee_id
      if (nominee.member_ids.length > 0) {
        for (const m of nominee.member_ids) {
          nomMembers.add(m)
          if (isWinner) winMembers.add(m)
        }
      } else {
        nomOthers.add(nominee.display_name)
        if (isWinner) winOthers.add(nominee.display_name)
      }
    }
    nomMembers.forEach(k => bump(members, k, "noms"))
    winMembers.forEach(k => bump(members, k, "wins"))
    nomOthers.forEach(k => bump(others, k, "noms"))
    winOthers.forEach(k => bump(others, k, "wins"))
  }
  return { members, others }
}

/** For each member, the categories they won, as shelf names: "Best Dressed", or "Best Duo (with Sam)" for a group win. Ties (no winner) and practice ballots are skipped. */
export function winNames(
  results: ResultRow[],
  categories: { id: string; name: string }[],
  nominees: Record<string, Nominee>,
  memberName: (id: string) => string,
): Record<string, string[]> {
  const catName = new Map(categories.map((c) => [c.id, c.name]))
  const out: Record<string, string[]> = {}
  for (const row of results) {
    const nominee = row.winner_nominee_id ? nominees[row.winner_nominee_id] : undefined
    const cat = catName.get(row.category_id)
    if (!nominee || !cat) continue
    for (const m of nominee.member_ids) {
      const others = nominee.member_ids.filter((x) => x !== m).map(memberName)
      ;(out[m] ??= []).push(others.length > 0 ? `${cat} (with ${others.join(", ")})` : cat)
    }
  }
  return out
}
