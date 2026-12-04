import type { LiveNominee, LiveVote } from "../../components/live/liveRound"

/** The bars take votes, the server sends counts: turn each count back into that many votes. */
export function votesFromCounts(rows: { id: string; count: number }[]): LiveVote[] {
    return rows.flatMap((r) => Array.from({ length: r.count }, (_, i) => ({ voter: `${r.id}#${i}`, nominee: r.id })))
}

type Person = { id: string; name: string; user_id: string | null }

/** Who this voter can pick: claimed members other than themselves, or the preset options. A group is picked from the same list. */
export function candidates(mode: "everyone" | "preset" | "group", members: Person[], options: { id: string; name: string }[], me: string | null, photos: Record<string, string | null>): LiveNominee[] {
    if (mode === "preset") return options.map((o) => ({ id: o.id, name: o.name }))
    return members.filter((m) => m.user_id && m.id !== me).map((m) => ({ id: m.id, name: m.name, photo: photos[m.id] ?? null }))
}
