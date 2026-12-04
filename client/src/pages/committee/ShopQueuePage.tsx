import { useCallback, useEffect, useState } from "react"
import { ShoppingBag } from "lucide-react"
import { fetchQueue, redeemTicket, reviewPurchase, type PurchaseView } from "../../api/shop"
import { fetchMembers } from "../../api/members"
import { SHOP } from "../../lib/shop/catalog"
import { failureMessage } from "../../lib/failure"
import { Button } from "../../ui/Button"
import { EmptyState } from "../../ui/EmptyState"
import { ErrorState } from "../../ui/ErrorState"
import { Screen } from "../../ui/Screen"
import { Skeleton, SkeletonScreen } from "../../ui/Skeleton"
import { useToast } from "../../ui/Toast"

const itemName = (p: PurchaseView) => SHOP.find((i) => i.id === p.itemId)?.name ?? p.itemId
/** The words the buyer wrote, for the committee to read. */
const summary = (p: PurchaseView): string => {
    const v = p.payload as Record<string, string | boolean | undefined>
    return [v.title, v.question, v.text, v.reason].filter((x): x is string => typeof x === "string" && x.length > 0).join(" · ")
}

/** Committee: approve or turn down shop requests, and redeem speech tickets on ceremony night. */
export default function ShopQueuePage() {
    const toast = useToast()
    const [rows, setRows] = useState<PurchaseView[] | null>(null)
    const [names, setNames] = useState<Record<string, string>>({})
    const [error, setError] = useState(false)
    const [busy, setBusy] = useState<string | null>(null)

    const load = useCallback(() => {
        setError(false)
        Promise.all([fetchQueue(), fetchMembers()]).then(
            ([q, m]) => {
                setRows(q)
                setNames(Object.fromEntries(m.filter((x) => x.user_id).map((x) => [x.user_id as string, x.name])))
            },
            () => setError(true),
        )
    }, [])
    useEffect(load, [load])

    const act = async (p: PurchaseView, run: () => Promise<void>, done: string) => {
        setBusy(p.id)
        try {
            await run()
            setRows((list) => (list ?? []).filter((x) => x.id !== p.id))
            toast.show(done)
        } catch (e) {
            console.error(e)
            toast.show(failureMessage("update this request", e))
        } finally {
            setBusy(null)
        }
    }

    const pending = (rows ?? []).filter((p) => p.status === "pending")
    const tickets = (rows ?? []).filter((p) => p.status === "active")
    return (
        <Screen title="Shop requests" back={{ to: "/app/profile", label: "You" }}>
            <div className="mx-auto max-w-xl space-y-6">
                {error ? (
                    <ErrorState title="Couldn't load requests" body="Check your connection and try again." onRetry={load} />
                ) : rows === null ? (
                    <SkeletonScreen label="Loading requests">
                        <Skeleton shape="card" height="120px" />
                    </SkeletonScreen>
                ) : rows.length === 0 ? (
                    <EmptyState icon={ShoppingBag} title="Nothing waiting" body="Polls, footnotes, named awards and typed titles show up here to approve. Speech tickets show up here to redeem." />
                ) : (
                    <>
                        {pending.length > 0 && (
                            <section className="space-y-3">
                                <h2 className="text-headline">To approve</h2>
                                <ul className="list-none space-y-3 p-0">
                                    {pending.map((p) => (
                                        <li key={p.id} className="rounded-card bg-surface p-4">
                                            <p className="text-headline">{itemName(p)}</p>
                                            <p className="text-subhead text-label-2">{names[p.userId] ?? "A member"}</p>
                                            {summary(p) && <p className="mt-1 text-callout">{summary(p)}</p>}
                                            <div className="mt-3 flex gap-2">
                                                <Button size="md" loading={busy === p.id} onClick={() => void act(p, () => reviewPurchase(p.id, true), "Approved")}>
                                                    Approve
                                                </Button>
                                                <Button size="md" variant="secondary" disabled={busy === p.id} onClick={() => void act(p, () => reviewPurchase(p.id, false), "Turned down and refunded")}>
                                                    Turn down
                                                </Button>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                        {tickets.length > 0 && (
                            <section className="space-y-3">
                                <h2 className="text-headline">Speech tickets</h2>
                                <ul className="list-none space-y-3 p-0">
                                    {tickets.map((p) => (
                                        <li key={p.id} className="flex items-center justify-between gap-3 rounded-card bg-surface p-4">
                                            <p className="text-callout font-bold">{names[p.userId] ?? "A member"}</p>
                                            <Button size="md" loading={busy === p.id} onClick={() => void act(p, () => redeemTicket(p.id), "Ticket redeemed")}>
                                                Redeem
                                            </Button>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </>
                )}
            </div>
        </Screen>
    )
}
