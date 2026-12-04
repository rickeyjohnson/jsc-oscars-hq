import type { VoteRow } from "../../types"

/** One more copy of the voter's current vote in the category, for each extra vote they spent there. No vote in that category means no effect. */
export function applyExtraVotes(votes: VoteRow[], extras: { voter_id: string; category_id: string }[]): VoteRow[] {
    if (extras.length === 0) return votes
    const out = [...votes]
    for (const e of extras) {
        const v = votes.find((x) => x.voter_id === e.voter_id && x.category_id === e.category_id)
        if (v) out.push(v)
    }
    return out
}
