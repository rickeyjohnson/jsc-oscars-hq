import { useEffect, useState } from "react"
import { Ticket } from "lucide-react"
import { useUserData } from "../../context/UserContenxt"
import { fetchMyPurchases, type PurchaseView } from "../../api/shop"
import { isTicket, ticketCode, ticketState } from "../../lib/shop/tickets"
import { EmptyState } from "../../ui/EmptyState"
import { ErrorState } from "../../ui/ErrorState"
import { Screen } from "../../ui/Screen"

/** Speech tickets bought in the Shop. Show one to the committee on ceremony night; they mark it redeemed. */
export default function Tickets() {
    const { profile } = useUserData()
    const [tickets, setTickets] = useState<PurchaseView[] | null>(null)
    const [error, setError] = useState(false)
    const load = () => {
        setError(false)
        if (!profile?.user_id) return
        fetchMyPurchases(profile.user_id).then((p) => setTickets(p.filter(isTicket)), () => setError(true))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(load, [profile?.user_id])
    return (
        <Screen title="Tickets" back={{ to: "/app/profile", label: "You" }}>
            <div className="mx-auto max-w-xl space-y-3">
                {error ? (
                    <ErrorState title="Couldn't load your tickets" body="Check your connection and try again." onRetry={load} />
                ) : tickets === null ? null : tickets.length === 0 ? (
                    <EmptyState icon={Ticket} title="No tickets yet" body="Buy an acceptance speech ticket in the Shop after the reveal." />
                ) : (
                    <ul className="list-none space-y-3 p-0">
                        {tickets.map((t) => {
                            const used = t.status === "redeemed"
                            return (
                                <li key={t.id} className={`rounded-card border-l-4 border-pebble-lemon bg-surface p-4 ${used ? "opacity-60" : ""}`}>
                                    <p className="text-caption-2 uppercase tracking-wider text-label-2">Acceptance speech</p>
                                    <p className="mt-1 font-display text-title-1 tabular-nums">{ticketCode(t)}</p>
                                    <p className="mt-1 text-callout">{used ? "Redeemed" : "Show this to the committee on ceremony night."}</p>
                                    <p className="mt-1 text-footnote text-label-2">{ticketState(t)} · works once</p>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </div>
        </Screen>
    )
}
