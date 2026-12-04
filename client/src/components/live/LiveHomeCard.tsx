import { useNavigate } from "react-router-dom"
import { fetchLiveState } from "../../api/live"
import { usePoll } from "../../lib/live/usePoll"
import { LiveBanner } from "./LiveBanner"

/** Home: appears only while a live category is open for voting. Says nothing else about the ballot. */
export function LiveHomeCard() {
    const nav = useNavigate()
    const { data } = usePoll(fetchLiveState, 5000)
    const c = data?.category
    if (!data || !c || c.state !== "voting") return null
    return (
        <div className="mb-4">
            <LiveBanner ballot={data.ballot.name} category={c.name} voted={c.voted} members={c.total} youVoted={!!c.my_vote} onOpen={() => nav("/app/live")} />
        </div>
    )
}
