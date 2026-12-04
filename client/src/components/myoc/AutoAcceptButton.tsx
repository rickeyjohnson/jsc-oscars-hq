import { useState } from "react"
import { Button } from "../../ui/Button"
import { useToast } from "../../ui/Toast"
import { redeemAutoAcceptance } from "../../api/shop"

/** Spends a MYOC auto acceptance token: the idea is accepted without a committee review. */
export default function AutoAcceptButton({ ideaId, ideaName, onDone }: { ideaId: string; ideaName: string; onDone: () => void }) {
    const toast = useToast()
    const [busy, setBusy] = useState(false)
    const go = async () => {
        setBusy(true)
        try {
            await redeemAutoAcceptance(ideaId)
            toast.show("Accepted. The committee will see it as accepted.")
            onDone()
        } catch (e) {
            toast.show(e instanceof Error ? e.message : "Couldn't auto accept that. Try again.")
        } finally {
            setBusy(false)
        }
    }
    return (
        <Button variant="tinted" size="md" aria-label={`Auto accept ${ideaName}`} loading={busy} loadingLabel="Accepting…" onClick={() => void go()}>
            Auto accept
        </Button>
    )
}
