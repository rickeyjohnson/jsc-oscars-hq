import { useState } from "react"
import { Button } from "../../ui/Button"
import { useToast } from "../../ui/Toast"
import { spendExtraVote } from "../../api/shop"

/** "Use my extra vote" on a category you voted in: your vote there counts double. One per ballot, and you can't take it back. */
export type ExtraVoteState = "available" | "spent_here" | "spent_elsewhere"

export default function ExtraVoteButton({ ballotId, categoryId, state, onSpent }: { ballotId: string; categoryId: string; state: ExtraVoteState; onSpent: () => void }) {
    const toast = useToast()
    const [busy, setBusy] = useState(false)
    if (state === "spent_here") return <p className="mt-2 text-footnote font-bold text-label-2">Extra vote used here: your vote counts double.</p>
    if (state === "spent_elsewhere") return null
    const spend = async () => {
        setBusy(true)
        try {
            await spendExtraVote(ballotId, categoryId)
            toast.show("Extra vote used. Your vote here counts double.")
            onSpent()
        } catch (e) {
            toast.show(e instanceof Error ? e.message : "Couldn't use your extra vote. Try again.")
        } finally {
            setBusy(false)
        }
    }
    return (
        <Button className="mt-2" variant="tinted" size="md" loading={busy} loadingLabel="Using…" onClick={() => void spend()}>
            Use my extra vote here
        </Button>
    )
}
