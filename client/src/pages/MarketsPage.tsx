import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import { ChevronDown, LineChart, Minus, Plus } from "lucide-react"
import { useUserData } from "../context/UserContenxt"
import { fetchBallotDetail, fetchBallotSummaries, fetchCurrentSeason } from "../api/ballots"
import { fetchPastStats } from "../api/pastStats"
import { listMySubmissions } from "../api/submissions"
import { fetchMembers } from "../api/members"
import { addCategory, addOutcome, createLine, fetchBalance, fetchLeaderboard, fetchMarkets, removeMarket, settleMarkets, trade, type LeaderRow, type LineMetric, type MarketView } from "../api/markets"
import { creditsForShares, prices, sharesForCredits } from "../lib/markets/lmsr"
import { seedPrices } from "../lib/markets/seed"
import { tradeAccess, type TradeAccess } from "../lib/markets/access"
import { fieldCls } from "../components/committee/ActionSheet"
import { Flair } from "../ui/Flair"
import { Button } from "../ui/Button"
import { Card } from "../ui/Card"
import { Chip } from "../ui/Chip"
import { EmptyState } from "../ui/EmptyState"
import { ListRow } from "../ui/ListRow"
import { MemberAvatar } from "../ui/MemberAvatar"
import { Screen } from "../ui/Screen"
import { SegmentedControl } from "../ui/SegmentedControl"
import { Skeleton, SkeletonScreen } from "../ui/Skeleton"
import { useToast } from "../ui/Toast"
import { PEBBLE_CLASS, PEBBLE_STROKE } from "../ui/logic/pebble"
import type { PebbleName } from "../ui/tokens"
import type { BallotDetail, Member, Season } from "../types"

const COLORS: PebbleName[] = ["sky", "tangerine", "lime", "grape", "strawberry", "lemon", "cherry"]
const f1 = (n: number) => (Math.round(n * 10) / 10).toString()

function PriceChart({ m }: { m: MarketView }) {
    const W = 320
    const H = 120
    const T = m.history.length
    const max = Math.max(60, ...m.history.flat())
    const x = (t: number) => 8 + (t * (W - 16)) / Math.max(1, T - 1)
    const y = (v: number) => H - 8 - (v / max) * (H - 16)
    return (
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Chance each nominee wins, over time" className="block h-auto w-full">
            {[0, 20, 40, 60].map((g) => (
                <line key={g} x1={8} x2={W - 8} y1={y(g)} y2={y(g)} className="stroke-sep" strokeWidth={1} />
            ))}
            {m.outcomes.map((o, i) => (
                <polyline key={o.outcomeId} fill="none" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className={PEBBLE_STROKE[COLORS[i % COLORS.length]]} points={m.history.map((r, t) => `${x(t)},${y(r[i] ?? 0)}`).join(" ")} />
            ))}
        </svg>
    )
}

function TradePanel({ m, i, balance, onDone }: { m: MarketView; i: number; balance: number; onDone: () => void }) {
    const toast = useToast()
    const o = m.outcomes[i]
    const held = m.myShares[o.outcomeId] ?? 0
    const [side, setSide] = useState<"buy" | "sell">("buy")
    const [amt, setAmt] = useState(5)
    const [busy, setBusy] = useState(false)
    const q = m.outcomes.map((x) => x.q)
    const sellShares = side === "sell" ? (amt === -1 ? held : held / 2) : 0
    const buyShares = side === "buy" ? sharesForCredits(q, i, amt) : 0
    const back = side === "sell" ? creditsForShares(q, i, sellShares) : 0
    const nextQ = q.map((v, j) => (j === i ? v + (side === "buy" ? buyShares : -sellShares) : v))
    const go = async () => {
        setBusy(true)
        try {
            await trade(o.outcomeId, side, side === "buy" ? amt : sellShares)
            toast.show(side === "buy" ? "Bought" : "Sold")
            onDone()
        } catch (e) {
            toast.show(e instanceof Error ? e.message : "Couldn't complete that. Try again.")
        } finally {
            setBusy(false)
        }
    }
    return (
        <div className="space-y-3 bg-surface-2 px-4 py-3">
            <SegmentedControl
                label="Buy or sell"
                idPrefix={`mk-side-${o.outcomeId}`}
                value={side}
                onChange={(v) => {
                    setSide(v)
                    setAmt(v === "buy" ? 5 : -2)
                }}
                options={[
                    { value: "buy", label: "Buy" },
                    { value: "sell", label: "Sell", muted: held === 0 },
                ]}
            />
            <div className="flex flex-wrap gap-2">
                {side === "buy"
                    ? [1, 5, 10, 25].map((c) => (
                          <Button key={c} size="sm" variant={amt === c ? "primary" : "secondary"} onClick={() => setAmt(c)}>
                              {c} cr
                          </Button>
                      ))
                    : [
                          [-2, "Half"],
                          [-1, "All"],
                      ].map(([v, l]) => (
                          <Button key={String(v)} size="sm" variant={amt === v ? "primary" : "secondary"} disabled={held === 0} onClick={() => setAmt(v as number)}>
                              {l}
                          </Button>
                      ))}
            </div>
            <p className="text-callout">
                {side === "buy"
                    ? `${amt} credits gets you ${f1(buyShares)} shares (parts of a share are fine). ${o.name} goes ${Math.round(o.price * 100)}% to ${Math.round(prices(nextQ)[i] * 100)}%.`
                    : held === 0
                      ? "You don't hold any shares to sell."
                      : `Sell ${f1(sellShares)} of your ${f1(held)} shares for ${f1(back)} credits at today's price.`}
            </p>
            <Button fullWidth loading={busy} disabled={side === "buy" ? amt > balance : held === 0} onClick={go}>
                {side === "buy" ? `Buy for ${amt} credits` : `Sell for ${f1(back)} credits`}
            </Button>
        </div>
    )
}

function MarketCard({ m, access, balance, isCommittee, detail, onChange }: { m: MarketView; access: TradeAccess; balance: number; isCommittee: boolean; detail: BallotDetail | null; onChange: () => void }) {
    const toast = useToast()
    const [open, setOpen] = useState<number | null>(null)
    const [adding, setAdding] = useState(false)
    const canTrade = access === "open" && m.status === "open"
    const cat = detail?.categories.find((c) => c.id === m.categoryId)
    const missing = (cat?.nominees ?? []).filter((n) => !m.outcomes.some((o) => o.nomineeId === n.id))
    const run = async (fn: () => Promise<unknown>, ok: string) => {
        try {
            await fn()
            toast.show(ok)
            onChange()
        } catch (e) {
            toast.show(e instanceof Error ? e.message : "Couldn't complete that. Try again.")
        }
    }
    return (
        <div className="space-y-3">
            <Card>
                <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-headline font-bold">{m.title}</p>
                    {m.status === "settled" ? <Chip>Paid out</Chip> : canTrade ? <Chip tone="success">Trading open</Chip> : <Chip>View only</Chip>}
                </div>
                {m.kind === "line" && <p className="mb-2 text-footnote text-label-2">Line {m.lineValue}{m.metric === "share" ? "%" : ""}. Over wins if the real number is higher. Settles when results are revealed.</p>}
                <PriceChart m={m} />
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                    {m.outcomes.map((o, i) => (
                        <span key={o.outcomeId} className="flex items-center gap-1.5 text-footnote text-label-2">
                            <span className={`size-2.5 rounded-full ${PEBBLE_CLASS[COLORS[i % COLORS.length]].bg}`} />
                            {o.name} {Math.round(o.price * 100)}%
                        </span>
                    ))}
                </div>
            </Card>
            <Card className="!p-0 divide-y divide-sep overflow-hidden">
                {m.outcomes.map((o, i) => {
                    const held = m.myShares[o.outcomeId] ?? 0
                    return (
                        <div key={o.outcomeId}>
                            <ListRow
                                title={o.name}
                                subtitle={held > 0 ? `You hold ${f1(held)} shares` : `${Math.round(o.price * 100)}c a share, pays 100c if ${m.kind === "line" ? "you're right" : "it wins"}`}
                                leading={m.kind === "line" ? undefined : <MemberAvatar name={o.name} size={40} decorative />}
                                trailing={
                                    canTrade ? (
                                        <Button size="sm" variant={open === i ? "secondary" : "primary"} onClick={() => setOpen(open === i ? null : i)}>
                                            {open === i ? "Close" : "Trade"}
                                        </Button>
                                    ) : undefined
                                }
                            />
                            {open === i && canTrade && (
                                <TradePanel
                                    m={m}
                                    i={i}
                                    balance={balance}
                                    onDone={() => {
                                        setOpen(null)
                                        onChange()
                                    }}
                                />
                            )}
                        </div>
                    )
                })}
                {canTrade && missing.length > 0 && <ListRow title="Someone's missing?" subtitle="Add a nominee from this category. They start at 3%." onClick={() => setAdding(!adding)} trailing={<Plus aria-hidden className="size-5 text-label-2" />} />}
                {adding && (
                    <div className="flex flex-wrap gap-2 bg-surface-2 px-4 py-3">
                        {missing.map((n) => (
                            <Button
                                key={n.id}
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                    setAdding(false)
                                    void run(() => addOutcome(m.id, n.id), `${n.display_name} added`)
                                }}
                            >
                                {n.display_name}
                            </Button>
                        ))}
                    </div>
                )}
            </Card>
            {isCommittee && m.status === "open" && m.history.length === 1 && (
                <Button variant="secondary" size="sm" onClick={() => void run(() => removeMarket(m.id), "Removed")}>
                    Remove this market (no trades yet)
                </Button>
            )}
        </div>
    )
}

function AddCategory({ detail, taken, past, onCreated }: { detail: BallotDetail; taken: Set<string>; past: Awaited<ReturnType<typeof fetchPastStats>>; onCreated: () => void }) {
    const toast = useToast()
    const options = detail.categories.filter((c) => !taken.has(c.id) && c.nominees.length >= 3)
    const [catId, setCatId] = useState("")
    const [picked, setPicked] = useState<string[]>([])
    const [busy, setBusy] = useState(false)
    const cat = options.find((c) => c.id === catId)
    const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 3 ? [...p, id] : p))
    const create = async () => {
        if (!cat) return
        const noms = cat.nominees.filter((n) => picked.includes(n.id))
        setBusy(true)
        try {
            await addCategory(cat.id, noms.map((n) => n.id), seedPrices(noms, past.available ? past.rows : []))
            toast.show("Category added")
            onCreated()
        } catch (e) {
            toast.show(e instanceof Error ? e.message : "Couldn't complete that. Try again.")
        } finally {
            setBusy(false)
        }
    }
    return (
        <Card>
            <p className="mb-3 text-headline font-bold">Add a category</p>
            <div className="space-y-3">
                <label className="block">
                    <span className="mb-1.5 block text-subhead font-bold text-label-2">Category on the ballot</span>
                    <select
                        className={fieldCls}
                        value={catId}
                        onChange={(e) => {
                            setCatId(e.target.value)
                            setPicked([])
                        }}
                    >
                        <option value="">Choose one</option>
                        {options.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                </label>
                {cat && (
                    <div>
                        <p className="mb-1.5 text-subhead font-bold text-label-2">Start with 3 nominees ({picked.length}/3)</p>
                        <div className="flex flex-wrap gap-2">
                            {cat.nominees.map((n) => (
                                <Button key={n.id} size="sm" variant={picked.includes(n.id) ? "primary" : "secondary"} onClick={() => toggle(n.id)}>
                                    {n.display_name}
                                </Button>
                            ))}
                        </div>
                        <p className="mt-2 text-footnote text-label-2">Starting chances come from past win rates. Others can add more nominees later.</p>
                    </div>
                )}
                <Button fullWidth loading={busy} disabled={!cat || picked.length !== 3} onClick={create}>
                    Create category
                </Button>
            </div>
        </Card>
    )
}

const LINE_TYPES: { value: LineMetric; label: string; step: number; start: number; unit: string }[] = [
    { value: "share", label: "Vote share", step: 5, start: 40, unit: "%" },
    { value: "votes", label: "Votes", step: 1, start: 4, unit: " votes" },
    { value: "turnout", label: "Voters", step: 1, start: 12, unit: " voters" },
    { value: "wins", label: "Awards won", step: 1, start: 2, unit: " wins" },
]

function MakeLine({ detail, members, onCreated }: { detail: BallotDetail; members: Member[]; onCreated: () => void }) {
    const toast = useToast()
    const [open, setOpen] = useState(false)
    const [metric, setMetric] = useState<LineMetric>("share")
    const t = LINE_TYPES.find((x) => x.value === metric)!
    const [catId, setCatId] = useState("")
    const [nomId, setNomId] = useState("")
    const [memberId, setMemberId] = useState("")
    const [n, setN] = useState(t.start)
    const [busy, setBusy] = useState(false)
    const cat = detail.categories.find((c) => c.id === catId)
    const catNeeded = metric !== "wins"
    const nomNeeded = metric === "share" || metric === "votes"
    const line = metric === "share" ? n : n + 0.5
    const ready = metric === "wins" ? !!memberId : !!cat && (!nomNeeded || !!nomId)
    const post = async () => {
        setBusy(true)
        try {
            await createLine({ metric, categoryId: catNeeded ? catId : undefined, nomineeId: nomNeeded ? nomId : undefined, memberId: metric === "wins" ? memberId : undefined, line })
            toast.show("Line posted")
            setOpen(false)
            onCreated()
        } catch (e) {
            toast.show(e instanceof Error ? e.message : "Couldn't complete that. Try again.")
        } finally {
            setBusy(false)
        }
    }
    return (
        <div className="space-y-3">
            {open && (
                <Card>
                    <p className="mb-3 text-headline font-bold">Make a line</p>
                    <div className="space-y-3">
                        <div className="flex flex-wrap gap-2">
                            {LINE_TYPES.map((x) => (
                                <Button
                                    key={x.value}
                                    size="sm"
                                    variant={metric === x.value ? "primary" : "secondary"}
                                    onClick={() => {
                                        setMetric(x.value)
                                        setN(x.start)
                                    }}
                                >
                                    {x.label}
                                </Button>
                            ))}
                        </div>
                        {catNeeded && (
                            <label className="block">
                                <span className="mb-1.5 block text-subhead font-bold text-label-2">Category on the ballot</span>
                                <select className={fieldCls} value={catId} onChange={(e) => { setCatId(e.target.value); setNomId("") }}>
                                    <option value="">Choose one</option>
                                    {detail.categories.map((c) => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                            </label>
                        )}
                        {nomNeeded && cat && (
                            <label className="block">
                                <span className="mb-1.5 block text-subhead font-bold text-label-2">Nominee</span>
                                <select className={fieldCls} value={nomId} onChange={(e) => setNomId(e.target.value)}>
                                    <option value="">Choose one</option>
                                    {cat.nominees.map((x) => (
                                        <option key={x.id} value={x.id}>{x.display_name}</option>
                                    ))}
                                </select>
                            </label>
                        )}
                        {metric === "wins" && (
                            <label className="block">
                                <span className="mb-1.5 block text-subhead font-bold text-label-2">Who</span>
                                <select className={fieldCls} value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                                    <option value="">Choose one</option>
                                    {members.map((x) => (
                                        <option key={x.id} value={x.id}>{x.name}</option>
                                    ))}
                                </select>
                            </label>
                        )}
                        <div>
                            <p className="mb-1.5 text-subhead font-bold text-label-2">Line</p>
                            <div className="flex items-center justify-between rounded-control bg-surface-2 px-2 py-1.5">
                                <Button size="sm" variant="secondary" aria-label="Lower the line" onClick={() => setN((v) => Math.max(0, v - t.step))} icon={<Minus aria-hidden className="size-4" />} />
                                <span className="text-title-2 font-bold">{line}{t.unit}</span>
                                <Button size="sm" variant="secondary" aria-label="Raise the line" onClick={() => setN((v) => v + t.step)} icon={<Plus aria-hidden className="size-4" />} />
                            </div>
                        </div>
                        <p className="text-footnote text-label-2">Over wins if the real number is above {line}{t.unit}. Starts at 50/50 and settles when results are revealed.</p>
                        <Button fullWidth loading={busy} disabled={!ready} onClick={post}>
                            Post line
                        </Button>
                    </div>
                </Card>
            )}
            <Button fullWidth variant={open ? "secondary" : "primary"} icon={open ? undefined : <Plus aria-hidden className="size-4" />} onClick={() => setOpen(!open)}>
                {open ? "Cancel" : "Make a line"}
            </Button>
        </div>
    )
}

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

const Faqs = () => (
    <Card className="!p-0 divide-y divide-sep overflow-hidden">
        <Faq q="How are the chances set?">Every nominee starts from our guess: half an even split, half their all-time win rate. After that only trading moves the price. Buying raises a nominee's price and lowers the others, and the first credits move it most. The chances always add up to 100%.</Faq>
        <Faq q="Can I buy part of a share?">Yes. You pick how many credits to spend, even 1, and get however many shares that buys, like 2.3. A share pays 1 credit if the nominee wins.</Faq>
        <Faq q="Can I sell?">Yes, any time trading is open. Sell half or all of what you hold and get credits back at today's price, which can be more or less than you paid.</Faq>
        <Faq q="When do I get paid?">Winnings are paid when the committee reveals the results. Until then your credits stay in your shares. This is play money only.</Faq>
        <Faq q="What are over/unders?">A line is a number, like "Rickey gets over 40% of the votes in Best Room". Buy the over if you think the real number will be higher, the under if lower. They pay out like any market when results are revealed, and a line that lands exactly on the number refunds you.</Faq>
        <Faq q="Someone is missing from a category">Anyone can add another nominee from that category. They start at 3%, and the price moves as people trade on them.</Faq>
    </Card>
)

export default function MarketsPage() {
    const { profile } = useUserData()
    const toast = useToast()
    const [season, setSeason] = useState<Season | null>(null)
    const [detail, setDetail] = useState<BallotDetail | null>(null)
    const [mainOpen, setMainOpen] = useState(false)
    const [submitted, setSubmitted] = useState(false)
    const [markets, setMarkets] = useState<MarketView[]>([])
    const [balance, setBalance] = useState(100)
    const [board, setBoard] = useState<LeaderRow[]>([])
    const [past, setPast] = useState<Awaited<ReturnType<typeof fetchPastStats>>>({ available: false })
    const [loading, setLoading] = useState(true)
    const [tab, setTab] = useState<"markets" | "lines" | "board">("markets")
    const [members, setMembers] = useState<Member[]>([])
    const [adding, setAdding] = useState(false)

    const load = useCallback(async () => {
        try {
            const s = await fetchCurrentSeason()
            setSeason(s)
            if (!s) return
            const ballots = (await fetchBallotSummaries()).filter((b) => b.season_id === s.id && b.round === "main")
            const open = ballots.find((b) => b.status === "open" && new Date(b.opens_at) <= new Date() && new Date(b.closes_at) > new Date())
            setMainOpen(!!open)
            const subs = profile ? await listMySubmissions(profile.user_id) : {}
            setSubmitted(ballots.some((b) => subs[b.id]))
            const [ms, bal, lb, ps, det, mem] = await Promise.all([fetchMarkets(s.id), fetchBalance(), fetchLeaderboard(s.id).catch(() => []), fetchPastStats().catch(() => ({ available: false }) as const), open ? fetchBallotDetail(open.id) : Promise.resolve(null), fetchMembers().catch(() => [] as Member[])])
            setMarkets(ms)
            setBalance(bal)
            setBoard(lb)
            setPast(ps)
            setDetail(det)
            setMembers(mem)
        } catch (e) {
            console.error(e)
        } finally {
            setLoading(false)
        }
    }, [profile])
    useEffect(() => {
        void load()
    }, [load])

    const access = useMemo(() => tradeAccess({ now: new Date(), ceremonyAt: season?.ceremony_at ?? null, releasedAt: season?.results_released_at ?? null, submitted, isCommittee: !!profile?.is_committee, mainBallotOpen: mainOpen }), [season, submitted, profile, mainOpen])
    const taken = useMemo(() => new Set(markets.filter((m) => m.kind === "category" && m.categoryId).map((m) => m.categoryId as string)), [markets])
    const canAdd = access === "open" && !!detail

    return (
        <Screen title="Markets" back={{ to: "/app/profile", label: "You" }} trailing={<Chip tone="gold">{f1(balance)} credits</Chip>}>
            <div className="mx-auto max-w-xl space-y-3">
                {loading ? (
                    <SkeletonScreen label="Loading markets">
                        <Skeleton shape="card" height="220px" />
                    </SkeletonScreen>
                ) : !season ? (
                    <EmptyState icon={LineChart} title="No season yet" body="Markets open with the next ballot." />
                ) : (
                    <>
                        <SegmentedControl
                            label="Markets"
                            idPrefix="mk-tab"
                            value={tab}
                            onChange={setTab}
                            options={[
                                { value: "markets", label: "Categories" },
                                { value: "lines", label: "Over/under" },
                                { value: "board", label: "Leaderboard" },
                            ]}
                        />
                        {access === "needs_submit" && (
                            <Card>
                                <p className="text-callout font-bold">Submit your ballot to trade</p>
                                <p className="text-footnote text-label-2">You can see prices now. Trading unlocks once you submit. It closes before the ceremony.</p>
                            </Card>
                        )}
                        {access === "closed" && (
                            <Card>
                                <p className="text-callout font-bold">Trading is closed</p>
                                <p className="text-footnote text-label-2">Winnings are paid when the results are revealed.</p>
                            </Card>
                        )}
                        {access === "committee_view" && (
                            <Card>
                                <p className="text-callout font-bold">View only</p>
                                <p className="text-footnote text-label-2">Ballots are closed, so the committee can only watch.</p>
                            </Card>
                        )}
                        {tab === "lines" ? (
                            <div className="space-y-3">
                                {markets.filter((m) => m.kind === "line").length === 0 && (
                                    <Card>
                                        <p className="text-callout font-bold">No lines yet</p>
                                        <p className="text-footnote text-label-2">Make the first one: pick something on the ballot and a number, and people take the over or the under.</p>
                                    </Card>
                                )}
                                {markets.filter((m) => m.kind === "line").map((m) => (
                                    <MarketCard key={m.id} m={m} access={access} balance={balance} isCommittee={!!profile?.is_committee} detail={detail} onChange={() => void load()} />
                                ))}
                                {canAdd && detail && <MakeLine detail={detail} members={members} onCreated={() => void load()} />}
                            </div>
                        ) : tab === "board" ? (
                            board.length === 0 ? (
                                <EmptyState icon={LineChart} title="No one has traded yet" body="The leaderboard fills in as people trade." />
                            ) : (
                                <Card className="!p-0 divide-y divide-sep overflow-hidden">
                                    <p className="px-4 pt-3 text-footnote text-label-2">Counts your credits on hand. Shares you hold count once results are revealed and paid out.</p>
                                    {board.map((r, i) => (
                                        <ListRow key={r.user_id} title={<>{`${i + 1}. ${r.name}`}<Flair name={r.name} /></>} leading={<MemberAvatar name={r.name} size={40} decorative />} trailing={<span className="text-callout font-bold">{(Number(r.profit ?? r.balance - 100) >= 0 ? "+" : "") + f1(Number(r.profit ?? r.balance - 100))} cr</span>} />
                                    ))}
                                </Card>
                            )
                        ) : (
                            <>
                                {markets.filter((m) => m.kind !== "line").length === 0 && (
                                    <Card>
                                        <p className="text-callout font-bold">No categories yet</p>
                                        <p className="text-footnote text-label-2">Add one and people can start trading on who wins it.</p>
                                    </Card>
                                )}
                                {markets.filter((m) => m.kind !== "line").map((m) => (
                                    <MarketCard key={m.id} m={m} access={access} balance={balance} isCommittee={!!profile?.is_committee} detail={detail} onChange={() => void load()} />
                                ))}
                                {adding && detail && (
                                    <AddCategory
                                        detail={detail}
                                        taken={taken}
                                        past={past}
                                        onCreated={() => {
                                            setAdding(false)
                                            void load()
                                        }}
                                    />
                                )}
                                {canAdd && (
                                    <Button fullWidth variant={adding ? "secondary" : "primary"} icon={adding ? undefined : <Plus aria-hidden className="size-4" />} onClick={() => setAdding(!adding)}>
                                        {adding ? "Cancel" : "Add a category"}
                                    </Button>
                                )}
                                {profile?.is_committee && markets.some((m) => m.status === "open") && season.results_released_at && (
                                    <Button
                                        variant="secondary"
                                        fullWidth
                                        onClick={() =>
                                            void settleMarkets(season.id)
                                                .then((n) => {
                                                    toast.show(`${n} markets paid out`)
                                                    return load()
                                                })
                                                .catch((e) => toast.show(e instanceof Error ? e.message : "Couldn't settle"))
                                        }
                                    >
                                        Pay out markets now
                                    </Button>
                                )}
                                <Faqs />
                            </>
                        )}
                    </>
                )}
            </div>
        </Screen>
    )
}
