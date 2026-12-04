import { useCallback, useEffect, useState, type ReactNode } from "react"
import { ChevronDown, ShoppingBag } from "lucide-react"
import { useUserData } from "../context/UserContenxt"
import { fetchCurrentSeason } from "../api/ballots"
import { fetchMembers } from "../api/members"
import { fetchSeasonResults } from "../api/results"
import { fetchBalance } from "../api/markets"
import { buy, fetchMyPurchases, type PurchaseView } from "../api/shop"
import { type ShopItem } from "../lib/shop/catalog"
import { ShopList } from "../components/shop/ShopList"
import { describeEarning } from "../lib/shop/earning"
import { buildPayload, fieldsFor, type FormCtx } from "../lib/shop/forms"
import { ActionSheet, fieldCls } from "../components/committee/ActionSheet"
import { Card } from "../ui/Card"
import { Screen } from "../ui/Screen"
import { Skeleton, SkeletonScreen } from "../ui/Skeleton"
import { useToast } from "../ui/Toast"

const EMPTY_CTX: FormCtx = { categories: [], won: [], members: [] }
function Faq({ q, children }: { q: string; children: ReactNode }) {
    const [open, setOpen] = useState(false)
    return (
        <div>
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-4 py-2 text-left">
                <span className="text-callout font-bold">{q}</span>
                <ChevronDown aria-hidden className={`size-5 shrink-0 text-label-2 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open && <div className="px-4 pb-4 text-footnote text-label-2">{children}</div>}
        </div>
    )
}

export default function ShopPage() {
    const { profile, member } = useUserData()
    const toast = useToast()
    const [loading, setLoading] = useState(true)
    const [balance, setBalance] = useState(100)
    const [released, setReleased] = useState(false)
    const [purchases, setPurchases] = useState<PurchaseView[]>([])
    const [ctx, setCtx] = useState<FormCtx>(EMPTY_CTX)
    const [buying, setBuying] = useState<ShopItem | null>(null)
    const [values, setValues] = useState<Record<string, string>>({})
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const load = useCallback(async () => {
        try {
            const [season, bal] = await Promise.all([fetchCurrentSeason(), fetchBalance()])
            setBalance(bal)
            const rel = Boolean(season?.results_released_at)
            setReleased(rel)
            if (profile?.user_id) setPurchases(await fetchMyPurchases(profile.user_id))
            if (rel && season) {
                const [{ categories, results }, members] = await Promise.all([fetchSeasonResults(season.id), fetchMembers()])
                const nominees = new Map(categories.flatMap((c) => c.nominees.map((n) => [n.id, n] as const)))
                const done = categories.filter((c) => results[c.id]?.winner_nominee_id)
                setCtx({
                    categories: done.map((c) => ({ value: c.id, label: c.name })),
                    won: done.filter((c) => member && nominees.get(results[c.id]?.winner_nominee_id ?? "")?.member_ids.includes(member.id)).map((c) => ({ value: c.id, label: c.name })),
                    members: members.map((m) => ({ value: m.id, label: m.name })),
                })
            }
        } catch (e) {
            console.error(e)
        } finally {
            setLoading(false)
        }
    }, [profile?.user_id, member])

    useEffect(() => {
        void load()
    }, [load])

    const open = (item: ShopItem) => {
        setValues({})
        setError(null)
        setBuying(item)
    }
    const fields = buying ? fieldsFor(buying.id, ctx) : []
    const noChoices = (buying?.id === "victory_lap" && ctx.won.length === 0) || (buying?.id === "asterisk" && ctx.categories.length === 0)

    const confirm = async () => {
        if (!buying) return
        const built = buildPayload(buying.id, values, ctx)
        if (!built.ok) return setError(built.error)
        setBusy(true)
        setError(null)
        try {
            await buy(buying.id, built.payload)
            toast.show(buying.needsApproval || (buying.id === "name_flair" && built.payload.custom) ? "Bought. The committee will look at it." : `${buying.name} is yours.`)
            setBuying(null)
            await load()
        } catch (e) {
            setError(e instanceof Error ? e.message : "Couldn't complete that. Try again.")
        } finally {
            setBusy(false)
        }
    }

    if (loading) {
        return (
            <Screen title="Shop" back={{ to: "/app/profile", label: "You" }}>
                <SkeletonScreen label="Loading the shop">
                    <Skeleton shape="card" />
                    <Skeleton shape="card" />
                </SkeletonScreen>
            </Screen>
        )
    }

    return (
        <Screen title="Shop" back={{ to: "/app/profile", label: "You" }}>
            <div className="space-y-4">
                <Card>
                    <p className="text-footnote text-label-2">Your credits</p>
                    <p className="text-stat font-display tabular-nums">{Math.round(balance * 10) / 10}</p>
                </Card>
                <ShopList balance={balance} released={released} purchases={purchases} onBuy={open} />
                <Card className="!p-0 divide-y divide-sep overflow-hidden">
                    <Faq q="How do I get credits?">{describeEarning()}</Faq>
                    <Faq q="Is this real money?">No. Credits are play money. Nothing is cashed out.</Faq>
                    <Faq q="What does the committee approve?">Anything other people will read: polls, footnotes, named awards and typed titles. If it's turned down, you get your credits back.</Faq>
                    <Faq q="Does shopping hurt my Markets rank?">No. The Markets board ranks lifetime market profit, so spending here never changes your place.</Faq>
                </Card>
            </div>
            <ActionSheet open={buying !== null} onClose={() => setBuying(null)} title={buying ? `${buying.name} for ${buying.price}` : "Buy"} confirmLabel={buying ? `Buy for ${buying.price}` : "Buy"} onConfirm={() => void confirm()} busy={busy} error={error} disabled={noChoices}>
                {buying && <p className="text-callout text-label-2">{buying.blurb}</p>}
                {noChoices && <p className="text-callout">{buying?.id === "victory_lap" ? "You haven't won a category this season." : "No results to footnote yet."}</p>}
                {fields.map((f) => (
                    <label key={f.key} className="block space-y-1">
                        <span className="text-footnote font-bold text-label-2">{f.label}</span>
                        {f.kind === "select" ? (
                            <select className={fieldCls} value={values[f.key] ?? ""} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}>
                                <option value="">Choose…</option>
                                {f.options?.map((o) => (
                                    <option key={o.value} value={o.value}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <input className={fieldCls} value={values[f.key] ?? ""} maxLength={f.max} placeholder={f.placeholder} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
                        )}
                    </label>
                ))}
            </ActionSheet>
            {!loading && purchases.length === 0 && <p className="mt-4 flex items-center gap-2 text-footnote text-label-2"><ShoppingBag aria-hidden className="size-4" />Nothing bought yet.</p>}
        </Screen>
    )
}
