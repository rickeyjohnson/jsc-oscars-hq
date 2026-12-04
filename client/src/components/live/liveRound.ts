export type LiveNominee = { id: string; name: string; photo?: string | null }
export type LiveVote = { voter: string; nominee: string }

/** Vote counts per nominee, in nominee order. One vote per voter (the first counts). */
export function tally(nominees: LiveNominee[], votes: LiveVote[]): Record<string, number> {
    const t: Record<string, number> = Object.fromEntries(nominees.map((n) => [n.id, 0]))
    const seen = new Set<string>()
    for (const v of votes) {
        if (seen.has(v.voter) || !(v.nominee in t)) continue
        seen.add(v.voter)
        t[v.nominee] += 1
    }
    return t
}

/** Everyone tied for the most votes; empty when nobody has voted. */
export function leaders(nominees: LiveNominee[], votes: LiveVote[]): LiveNominee[] {
    const t = tally(nominees, votes)
    const top = Math.max(0, ...Object.values(t))
    return top === 0 ? [] : nominees.filter((n) => t[n.id] === top)
}

/** A round ends when the committee stops it or every member has voted. */
export function roundDone(stopped: boolean, voted: number, members: number): boolean {
    return stopped || voted >= members
}

/** Bars grow against the leader, with a floor so the first few votes don't fill the whole graph. */
export function barPercent(count: number, top: number): number {
    return Math.min(100, Math.max(count > 0 ? 6 : 2, (count / Math.max(4, top)) * 100))
}
