import { supabase } from "../supabaseClient"

export type TrophyAward = { id: string; member_id: string; semester: string; award: string; /** Approved by the committee. False = claimed, waiting. */ verified: boolean }
export type PendingClaim = { id: string; member_id: string; semester: string; award: string; created_at: string }

// trophy_awards is not in the generated types until they are regenerated after the migration.
type Err = { message?: string; code?: string } | null
type Loose = {
    from: (t: string) => {
        select: (c: string) => PromiseLike<{ data: TrophyAward[] | null; error: Err }> & { eq: (c: string, v: boolean) => { order: (c: string, o: { ascending: boolean }) => PromiseLike<{ data: PendingClaim[] | null; error: Err }> } }
        insert: (v: unknown) => PromiseLike<{ error: Err }>
        update: (v: unknown) => { eq: (c: string, v: string) => PromiseLike<{ error: Err }> }
        delete: () => { eq: (c: string, v: string) => PromiseLike<{ error: Err }> }
    }
}
const db = supabase as unknown as Loose

export const TROPHIES_UNAVAILABLE = "Trophy names aren't set up yet"
const isMissing = (e: NonNullable<Err>) => e.code === "42P01" || e.code === "PGRST205" || /trophy_awards/.test(e.message ?? "")

/** Every named award. A missing table reads as "none yet", so the shelf still shows the wins. */
export const fetchAwards = async (): Promise<TrophyAward[]> => {
    const { data, error } = await db.from("trophy_awards").select("id, member_id, semester, award, verified")
    if (error) {
        if (isMissing(error)) return []
        // Before the approval migration there is no verified column: every award counts as approved.
        if (error.code === "42703" || /verified/.test(error.message ?? "")) {
            const old = await db.from("trophy_awards").select("id, member_id, semester, award")
            if (old.error) throw new Error(old.error.message)
            return (old.data ?? []).map((a) => ({ ...a, verified: true }))
        }
        throw new Error(error.message)
    }
    return (data ?? []).map((a) => ({ ...a, verified: a.verified !== false }))
}

export const addAward = async (memberId: string, semester: string, award: string): Promise<void> => {
    const { error } = await db.from("trophy_awards").insert({ member_id: memberId, semester: semester.trim(), award: award.trim() })
    if (error) throw new Error(isMissing(error) ? TROPHIES_UNAVAILABLE : error.message)
}

export const renameAward = async (id: string, award: string): Promise<void> => {
    const { error } = await db.from("trophy_awards").update({ award: award.trim() }).eq("id", id)
    if (error) throw new Error(error.message)
}

export const removeAward = async (id: string): Promise<void> => {
    const { error } = await db.from("trophy_awards").delete().eq("id", id)
    if (error) throw new Error(error.message)
}

/** Committee: every claim still waiting for approval, oldest first. */
export const fetchPendingClaims = async (): Promise<PendingClaim[]> => {
    const { data, error } = await db.from("trophy_awards").select("id, member_id, semester, award, created_at").eq("verified", false).order("created_at", { ascending: true })
    if (error) {
        if (isMissing(error) || error.code === "42703" || /verified/.test(error.message ?? "")) return []
        throw new Error(error.message)
    }
    return data ?? []
}

/** Committee: approve a claim so it counts as confirmed. */
export const approveClaim = async (id: string): Promise<void> => {
    const { error } = await db.from("trophy_awards").update({ verified: true }).eq("id", id)
    if (error) throw new Error(error.message)
}

/** Committee: turn a claim down. It comes off the member's shelf. */
export const rejectClaim = (id: string): Promise<void> => removeAward(id)
