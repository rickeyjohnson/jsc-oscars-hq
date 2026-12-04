import { useEffect, useState } from "react"
import { Radio } from "lucide-react"
import { fetchLiveState, liveVote } from "../api/live"
import { fetchMemberAvatars, fetchMembers } from "../api/members"
import type { Member } from "../types"
import { Confetti } from "../components/live/Confetti"
import { LiveVoteCard } from "../components/live/LiveVoteCard"
import { candidates } from "../lib/live/nominees"
import { usePoll } from "../lib/live/usePoll"
import { EmptyState } from "../ui/EmptyState"
import { ErrorState } from "../ui/ErrorState"
import { Screen } from "../ui/Screen"
import { Skeleton } from "../ui/Skeleton"
import { useToast } from "../ui/Toast"

/** Members (and the committee) vote here while a live ballot is on. No results until the category is done. */
export default function LivePage() {
    const toast = useToast()
    const { data, error, reload } = usePoll(fetchLiveState, 2000)
    const [members, setMembers] = useState<Member[]>([])
    const [photos, setPhotos] = useState<Record<string, string | null>>({})
    useEffect(() => {
        fetchMembers().then(setMembers).catch(() => {})
        fetchMemberAvatars().then(setPhotos).catch(() => {})
    }, [])

    const vote = (catId: string) => async (nominee: string) => {
        try {
            await liveVote(catId, nominee)
        } catch (e) {
            toast.show((e as Error).message)
        }
        reload()
    }

    return (
        <Screen title="Live voting" back={{ to: "/app", label: "Home" }}>
            {data === undefined && !error && <Skeleton shape="card" />}
            {data === undefined && error && <ErrorState title="Couldn't load live voting" body="Check your connection and try again." onRetry={reload} />}
            {data === null && <EmptyState icon={Radio} title="Nothing is live right now" body="When the committee starts the live ballot, it shows up here and on Home." />}
            {data && !data.category && <EmptyState icon={Radio} title="Next category coming up" body="Stay on this screen. Voting opens in a moment." />}
            {data?.category && (() => {
                const c = data.category
                const done = c.state === "done"
                const win = c.winners ?? []
                return (
                    <div className="space-y-4">
                        <div>
                            <p className="text-footnote font-bold text-danger">{done ? "Final result" : "Live voting now"}</p>
                            <h2 className="text-title-2">{c.name}</h2>
                            <p className="text-footnote text-label-2">{c.voted} of {c.total} voted</p>
                        </div>
                        {done && win.length > 0 && (
                            <div className="relative overflow-hidden rounded-card bg-surface p-4">
                                <Confetti count={40} />
                                <p className="text-footnote text-label-2">{win.length > 1 ? "Tie" : "Winner"}</p>
                                <p className="text-title-1 font-display">{win.map((w) => w.name).join(" & ")}</p>
                            </div>
                        )}
                        {done && win.length === 0 && <p className="text-callout text-label-2">Nobody voted.</p>}
                        <LiveVoteCard
                            key={c.id}
                            nominees={candidates(c.mode, members, c.options, data.me, photos)}
                            myVote={c.my_vote}
                            done={done}
                            onVote={vote(c.id)}
                            groupSize={c.mode === "group" ? (c.group_size ?? 2) : undefined}
                        />
                        {!done && c.my_vote && <p className="text-center text-footnote text-label-2">Results show on the big screen when voting ends.</p>}
                    </div>
                )
            })()}
        </Screen>
    )
}
