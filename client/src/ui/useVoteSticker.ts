import { useEffect, useState } from "react"
import { fetchBallotSummaries, fetchCurrentSeason } from "../api/ballots"
import { listMySubmissions } from "../api/submissions"
import { useUserData } from "../context/UserContenxt"
import { fetchMyPastVotes } from "../api/pastVotes"
import { buildStickers, type PastStickerRow, type StickerRow } from "../lib/stickers"

export type VoteStickers = { rows: StickerRow[]; past: PastStickerRow[]; logo: string | null }
const EMPTY: VoteStickers = { rows: [], past: [], logo: null }
const TTL_MS = 60_000
let cache: { key: string; at: number; p: Promise<VoteStickers> } | null = null

/** Forget the loaded stickers (call after submitting a ballot). */
export const invalidateVoteStickers = (): void => {
    cache = null
    listeners.forEach((l) => l())
}
const listeners = new Set<() => void>()

const load = (userId: string, memberId: string): Promise<VoteStickers> => {
    const key = `${userId}:${memberId}`
    if (!cache || cache.key !== key || Date.now() - cache.at > TTL_MS) {
        const p = Promise.resolve().then(() => Promise.all([fetchBallotSummaries(false), fetchCurrentSeason(), listMySubmissions(userId), fetchMyPastVotes(memberId)])).then(([ballots, season, subs, past]) => buildStickers(ballots, subs, past, memberId, season, new Date()))
        cache = { key, at: Date.now(), p }
        p.catch(() => {
            if (cache?.p === p) cache = null
        })
    }
    return cache.p
}

/** The member's voting stickers (for the Labs page) and the one on the logo, if any. Quiet on failure: no stickers. */
export function useVoteStickers(): VoteStickers & { loading: boolean } {
    // Outside the provider (signed-out screens, some tests) there is simply no member: no stickers.
    let ctx: ReturnType<typeof useUserData> | null = null
    try {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        ctx = useUserData()
    } catch {
        ctx = null
    }
    const userId = ctx?.profile?.user_id
    const memberId = ctx?.member?.id
    const [state, setState] = useState<VoteStickers>(EMPTY)
    const [loading, setLoading] = useState(Boolean(userId && memberId))
    const [bump, setBump] = useState(0)
    useEffect(() => {
        const l = () => setBump((n) => n + 1)
        listeners.add(l)
        return () => void listeners.delete(l)
    }, [])
    useEffect(() => {
        if (!userId || !memberId) {
            setState(EMPTY)
            setLoading(false)
            return
        }
        let live = true
        setLoading(true)
        load(userId, memberId).then(
            (v) => live && (setState(v), setLoading(false)),
            () => live && (setState(EMPTY), setLoading(false)),
        )
        return () => {
            live = false
        }
    }, [userId, memberId, bump])
    return { ...state, loading }
}
