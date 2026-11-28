import { useEffect, useState } from "react"
import { useParams } from "react-router-dom"
import { fetchBallotDetail } from "../../api/ballots"
import { fetchMemberAvatars, fetchMembers } from "../../api/members"
import CategoryVoteCard from "../../components/vote/CategoryVoteCard"
import { ErrorState } from "../../ui/ErrorState"
import { Screen } from "../../ui/Screen"
import { Skeleton, SkeletonScreen } from "../../ui/Skeleton"
import type { BallotDetail, Member } from "../../types"

const noop = () => {}

/** Committee only: the ballot as a member sees it, every category stacked. Nothing here can cast a vote. */
export default function BallotPreviewPage() {
    const { ballotId } = useParams()
    const [ballot, setBallot] = useState<BallotDetail | null>(null)
    const [members, setMembers] = useState<Member[]>([])
    const [avatars, setAvatars] = useState<Record<string, string | null>>({})
    const [error, setError] = useState(false)
    const [attempt, setAttempt] = useState(0)
    const back = { to: ballotId ? `/app/profile/ballots/${ballotId}` : "/app/profile/ballots", label: "Ballot" }

    useEffect(() => {
        if (!ballotId) return
        let live = true
        setError(false)
        void (async () => {
            try {
                const d = await fetchBallotDetail(ballotId)
                if (!live) return
                setBallot(d)
                void fetchMemberAvatars().then((a) => live && setAvatars(a), () => {})
                void fetchMembers().then((m) => live && setMembers(m), () => {})
            } catch {
                if (live) setError(true)
            }
        })()
        return () => {
            live = false
        }
    }, [ballotId, attempt])

    if (error) return <Screen title="Preview" back={back}><ErrorState title="Couldn't load this ballot" body="Check your connection and try again." onRetry={() => setAttempt((n) => n + 1)} /></Screen>
    if (!ballot) return <Screen title="Preview" back={back}><SkeletonScreen label="Loading preview"><Skeleton shape="card" height="160px" /></SkeletonScreen></Screen>

    return (
        <Screen title={`Preview: ${ballot.name}`} back={back}>
            <div className="mx-auto max-w-xl space-y-4">
                <p className="rounded-card bg-surface p-3 text-footnote text-label-2">This is what members see. Voting is turned off here, so nothing you tap is saved.</p>
                {ballot.categories.length === 0 && <p className="text-callout text-label-2">No categories yet.</p>}
                {ballot.categories.map((c, i) => (
                    <CategoryVoteCard
                        key={c.id}
                        category={c}
                        index={i}
                        total={ballot.categories.length}
                        selectedId={undefined}
                        pending={false}
                        current
                        readOnly
                        myMemberId={null}
                        members={members}
                        avatars={avatars}
                        message={null}
                        registerRef={noop}
                        onVote={noop}
                        onClear={noop}
                        onAddOption={noop}
                        onAddGroup={noop}
                        groupOpen={false}
                        onGroupOpenChange={noop}
                    />
                ))}
            </div>
        </Screen>
    )
}
