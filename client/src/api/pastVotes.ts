import { supabase } from "../supabaseClient"

export type PastVote = { season_label: string; ballot_label: string; voted_at: string | null }

// past_votes is not in the generated types until they are regenerated after the migration.
type Loose = { from: (t: string) => { select: (c: string) => { eq: (c: string, v: string) => PromiseLike<{ data: PastVote[] | null; error: { message?: string } | null }> } } }

/** This member's votes in past semesters. A missing table or a bad connection reads as none. */
export const fetchMyPastVotes = async (memberId: string, client: Loose = supabase as unknown as Loose): Promise<PastVote[]> => {
    try {
        const { data, error } = await client.from("past_votes").select("season_label, ballot_label, voted_at").eq("member_id", memberId)
        return error ? [] : (data ?? [])
    } catch {
        return []
    }
}
