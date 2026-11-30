import { useCallback, useEffect, useState } from "react"
import { Award } from "lucide-react"
import { approveClaim, fetchPendingClaims, rejectClaim, type PendingClaim } from "../../api/trophies"
import { fetchMembers } from "../../api/members"
import { failureMessage } from "../../lib/failure"
import { Button } from "../../ui/Button"
import { EmptyState } from "../../ui/EmptyState"
import { ErrorState } from "../../ui/ErrorState"
import { Screen } from "../../ui/Screen"
import { Skeleton, SkeletonScreen } from "../../ui/Skeleton"
import { useToast } from "../../ui/Toast"

/** Committee: approve or turn down the awards members claimed from Settings. */
export default function AwardClaimsPage() {
    const toast = useToast()
    const [claims, setClaims] = useState<PendingClaim[] | null>(null)
    const [names, setNames] = useState<Record<string, string>>({})
    const [error, setError] = useState(false)
    const [busy, setBusy] = useState<string | null>(null)

    const load = useCallback(() => {
        setError(false)
        Promise.all([fetchPendingClaims(), fetchMembers()]).then(
            ([c, m]) => {
                setClaims(c)
                setNames(Object.fromEntries(m.map((x) => [x.id, x.name])))
            },
            () => setError(true),
        )
    }, [])
    useEffect(load, [load])

    const decide = async (c: PendingClaim, approve: boolean) => {
        setBusy(c.id)
        try {
            await (approve ? approveClaim(c.id) : rejectClaim(c.id))
            setClaims((list) => (list ?? []).filter((x) => x.id !== c.id))
            toast.show(approve ? "Approved" : "Turned down")
        } catch (e) {
            console.error(e)
            toast.show(failureMessage(approve ? "approve this claim" : "turn down this claim", e))
        } finally {
            setBusy(null)
        }
    }

    return (
        <Screen title="Award claims" back={{ to: "/app/profile", label: "You" }}>
            <div className="mx-auto max-w-xl space-y-3">
                {error ? (
                    <ErrorState title="Couldn't load claims" body="Check your connection and try again." onRetry={load} />
                ) : claims === null ? (
                    <SkeletonScreen label="Loading claims">
                        <Skeleton shape="card" height="120px" />
                    </SkeletonScreen>
                ) : claims.length === 0 ? (
                    <EmptyState icon={Award} title="No claims waiting" body="When a member claims an award in Settings, it shows up here." />
                ) : (
                    <ul className="list-none space-y-3 p-0">
                        {claims.map((c) => (
                            <li key={c.id} className="rounded-card bg-surface p-4">
                                <p className="text-headline">{c.award}</p>
                                <p className="text-subhead text-label-2">
                                    {names[c.member_id] ?? "A member"} · {c.semester}
                                </p>
                                <div className="mt-3 flex gap-2">
                                    <Button size="md" loading={busy === c.id} onClick={() => void decide(c, true)}>
                                        Approve
                                    </Button>
                                    <Button size="md" variant="secondary" disabled={busy === c.id} onClick={() => void decide(c, false)}>
                                        Turn down
                                    </Button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </Screen>
    )
}
