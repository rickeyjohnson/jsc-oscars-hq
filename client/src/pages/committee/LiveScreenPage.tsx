import { useEffect, useState } from "react"
import { fetchLiveScreen } from "../../api/live"
import { fetchMemberAvatars, fetchMembers } from "../../api/members"
import { formatCeremony } from "../../lib/ceremony"
import { WinnerReveal } from "../../components/live/WinnerReveal"
import { LiveBars } from "../../components/live/LiveBars"
import { votesFromCounts } from "../../lib/live/nominees"
import { usePoll } from "../../lib/live/usePoll"

/** Committee only: the projector view. Bars grow as votes arrive; winner and confetti when the category is done. */
export default function LiveScreenPage() {
    const { data } = usePoll(fetchLiveScreen, 1500)
    const [photos, setPhotos] = useState<Record<string, string | null>>({})
    const [names, setNames] = useState<Record<string, string>>({})
    useEffect(() => {
        fetchMemberAvatars().then(setPhotos).catch(() => {})
        fetchMembers().then((m) => setNames(Object.fromEntries(m.map((x) => [x.id, x.name])))).catch(() => {})
    }, [])
    const c = data?.category
    const done = c?.state === "done"
    const [height, setHeight] = useState(() => window.innerHeight)
    useEffect(() => {
        const on = () => setHeight(window.innerHeight)
        window.addEventListener("resize", on)
        return () => window.removeEventListener("resize", on)
    }, [])
    const nominees = (data?.nominees ?? []).map((n) => ({ id: n.id, name: n.name, photo: c?.mode === "everyone" ? photos[n.id] ?? null : null }))
    const win = data?.winners ?? []
    return (
        <div className="relative min-h-dvh overflow-hidden bg-bg p-6 text-label sm:p-10">
            {!data?.ballot && <p className="py-32 text-center text-title-2 text-label-2">No live ballot yet.</p>}
            {data?.ballot && data.ballot.status === "scheduled" && (
                <p className="py-32 text-center text-title-2 text-label-2">{data.ballot.starts_at ? `Starts with the ceremony, ${formatCeremony(data.ballot.starts_at)}.` : "Starting soon."}</p>
            )}
            {data?.ballot && data.ballot.status !== "scheduled" && !c && <p className="py-32 text-center text-title-2 text-label-2">{data.ballot.status === "closed" ? "That's the ballot. Thanks everyone." : "Next category coming up."}</p>}
            {c && done && win.length > 0 && (
                <WinnerReveal
                    key={c.id}
                    name={win.map((w) => w.name).join(" & ")}
                    category={c.name}
                    faces={win.flatMap((w) => w.id.split("|").map((id) => ({ id, name: names[id] ?? w.name, photo: photos[id] ?? null })))}
                />
            )}
            {c && (
                <div className="relative mx-auto max-w-[1600px] space-y-6 overflow-hidden">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <p className="text-callout font-bold text-danger">{done ? "Winner" : "Live voting now"}</p>
                            <h1 className="text-large-title font-display">{done && win.length ? win.map((w) => w.name).join(" & ") : c.name}</h1>
                            {done && <p className="text-title-3 text-label-2">{win.length > 1 ? `Tie. ${c.name}` : c.name}</p>}
                        </div>
                        <span className="shrink-0 rounded-control bg-surface px-4 py-2 text-title-3 font-bold tabular-nums">{data?.voted ?? 0} of {data?.total ?? 0} voted</span>
                    </div>
                    {nominees.length ? (
                        <LiveBars nominees={nominees} votes={votesFromCounts(data?.nominees ?? [])} done={!!done} layout="columns" showPhotos height={Math.max(360, height - 260)} />
                    ) : (
                        <p className="py-32 text-center text-title-2 text-label-2">Waiting for the first vote.</p>
                    )}
                </div>
            )}
        </div>
    )
}
