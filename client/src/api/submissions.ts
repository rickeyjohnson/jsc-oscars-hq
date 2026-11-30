import { supabase } from "../supabaseClient"

// Ballot submission = a confirmation only; votes stay editable until the ballot closes.
// FUTURE (Task 20, deferrable): persist in a ballot_submissions table so the committee can see who submitted;
// swap `submissionIO` to a DB-backed implementation. Until then the state is per device (localStorage).
export type SubmissionIO = { get(ballotId: string): Promise<string | null>; submit(ballotId: string): Promise<string> }

export const submissionKey = (ballotId: string, userId: string) => `jsc.submitted.v1.${ballotId}.${userId}`

export function localSubmissionIO(storage: Storage | null, userId: string, now: () => Date): SubmissionIO {
    return {
        async get(ballotId) {
            try {
                return storage?.getItem(submissionKey(ballotId, userId)) ?? null
            } catch {
                return null
            }
        },
        async submit(ballotId) {
            const at = now().toISOString()
            try {
                storage?.setItem(submissionKey(ballotId, userId), at)
            } catch {
                // storage unavailable: the confirmation still shows for this visit
            }
            return at
        },
    }
}

const browserStorage = (): Storage | null => {
    try {
        return typeof localStorage === "undefined" ? null : localStorage
    } catch {
        return null
    }
}

// ballot_submissions is not in the generated types until they are regenerated after the migration.
type Err = { message?: string; code?: string } | null
type Loose = {
    from: (t: string) => {
        select: (c: string) => { eq: (c: string, v: string) => { maybeSingle: () => PromiseLike<{ data: { submitted_at: string } | null; error: Err }> } } & PromiseLike<{ data: { ballot_id: string; submitted_at: string }[] | null; error: Err }>
        upsert: (v: unknown, o: unknown) => { select: (c: string) => { maybeSingle: () => PromiseLike<{ data: { submitted_at: string } | null; error: Err }> } }
    }
}
const db = supabase as unknown as Loose

type SubmitterClient = { from: (t: string) => { select: (c: string) => { eq: (c: string, v: string) => PromiseLike<{ data: { user_id: string }[] | null; error: Err }> } } }

/** Who submitted this ballot (user ids). Members only get their own row; the committee gets everyone's. A failure reads as nobody. */
export async function fetchSubmitterIds(ballotId: string, client: SubmitterClient = supabase as unknown as SubmitterClient): Promise<string[]> {
    try {
        const { data, error } = await client.from("ballot_submissions").select("user_id").eq("ballot_id", ballotId)
        return error ? [] : (data ?? []).map((r) => r.user_id)
    } catch {
        return []
    }
}

/** The saved copy is the truth when it exists; this device's copy covers a missing table or a bad connection. */
export function dbSubmissionIO(local: SubmissionIO, client: Loose = db): SubmissionIO {
    return {
        async get(ballotId) {
            try {
                const { data, error } = await client.from("ballot_submissions").select("submitted_at").eq("ballot_id", ballotId).maybeSingle()
                if (!error && data) return data.submitted_at
            } catch {
                /* fall back to this device */
            }
            return local.get(ballotId)
        },
        async submit(ballotId) {
            const at = await local.submit(ballotId)
            try {
                const { data, error } = await client.from("ballot_submissions").upsert({ ballot_id: ballotId }, { onConflict: "ballot_id,user_id", ignoreDuplicates: true }).select("submitted_at").maybeSingle()
                if (!error && data) return data.submitted_at
            } catch {
                /* the confirmation still shows; this device remembers it */
            }
            return at
        },
    }
}

/** Every ballot this member submitted, ballot id to time: saved copies plus anything only this device knows. */
export async function listMySubmissions(userId: string, storage: Storage | null = browserStorage(), client: Loose = db): Promise<Record<string, string>> {
    const out: Record<string, string> = {}
    try {
        if (storage) {
            const suffix = `.${userId}`
            for (let i = 0; i < storage.length; i++) {
                const k = storage.key(i)
                if (k && k.startsWith("jsc.submitted.v1.") && k.endsWith(suffix)) {
                    const at = storage.getItem(k)
                    if (at) out[k.slice("jsc.submitted.v1.".length, k.length - suffix.length)] = at
                }
            }
        }
    } catch {
        /* storage unavailable */
    }
    try {
        const { data, error } = await (client.from("ballot_submissions").select("ballot_id, submitted_at") as unknown as PromiseLike<{ data: { ballot_id: string; submitted_at: string }[] | null; error: Err }>)
        if (!error) for (const r of data ?? []) out[r.ballot_id] = r.submitted_at
    } catch {
        /* this device's copies are what we have */
    }
    return out
}

export const submissionIO: (userId: string) => SubmissionIO = (userId) => dbSubmissionIO(localSubmissionIO(browserStorage(), userId, () => new Date()))
