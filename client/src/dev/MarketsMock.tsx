import { useState, type ReactNode } from "react"
import { ChevronDown, Minus, Plus } from "lucide-react"
import { Button } from "../ui/Button"
import { Card } from "../ui/Card"
import { Chip } from "../ui/Chip"
import { ListRow } from "../ui/ListRow"
import { SegmentedControl } from "../ui/SegmentedControl"
import { TabBar } from "../ui/TabBar"
import { TextField } from "../ui/TextField"
import { MemberAvatar } from "../ui/MemberAvatar"
import { PEBBLE_CLASS, PEBBLE_STROKE } from "../ui/logic/pebble"
import type { PebbleName } from "../ui/tokens"

const COLORS: PebbleName[] = ["sky", "tangerine", "lime", "grape", "strawberry"]
const MEMBERS = ["Rickey", "Kadin", "Dakarai", "Langston", "Anthony", "Micah", "Jonathan", "John Sampson"]
const LIQ = 40 // bigger = prices move less per credit

// Logarithmic market maker: price_i = e^(q_i/LIQ) / sum(e^(q_j/LIQ)). A share pays 1 credit (100c) if it wins; shares can be any fraction.
const cost = (q: number[]) => LIQ * Math.log(q.reduce((t, v) => t + Math.exp(v / LIQ), 0))
const priceOf = (q: number[]) => {
    const sum = q.reduce((t, v) => t + Math.exp(v / LIQ), 0)
    return q.map((v) => Math.exp(v / LIQ) / sum)
}
const withQ = (q: number[], i: number, d: number) => q.map((v, j) => (j === i ? v + d : v))
function sharesFor(q: number[], i: number, credits: number) {
    let lo = 0
    let hi = credits * 100
    for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2
        if (cost(withQ(q, i, mid)) - cost(q) < credits) lo = mid
        else hi = mid
    }
    return lo
}
const creditsBack = (q: number[], i: number, shares: number) => cost(q) - cost(withQ(q, i, -shares))

type Mk = { names: string[]; q: number[]; held: number[]; history: number[][]; balance: number }
const initMk = (names: string[]): Mk => {
    const p = names.map(() => 1 / names.length)
    const row = p.map((v) => Math.round(v * 100))
    return { names, q: p.map((v) => LIQ * Math.log(v)), held: names.map(() => 0), history: [row, row], balance: 100 }
}

function TradePanel({ mk, i, onDone }: { mk: Mk; i: number; onDone: (next: Mk) => void }) {
    const [side, setSide] = useState<"buy" | "sell">("buy")
    const [amt, setAmt] = useState(5)
    const price = priceOf(mk.q)
    const held = mk.held[i]
    const sellShares = side === "sell" ? (amt === -1 ? held : Math.min(held, held * (amt === -2 ? 0.5 : 1))) : 0
    const buyShares = side === "buy" ? sharesFor(mk.q, i, amt) : 0
    const back = side === "sell" ? creditsBack(mk.q, i, sellShares) : 0
    const nextQ = withQ(mk.q, i, side === "buy" ? buyShares : -sellShares)
    const go = () => {
        const held2 = mk.held.map((h, j) => (j === i ? h + (side === "buy" ? buyShares : -sellShares) : h))
        onDone({ ...mk, q: nextQ, held: held2, balance: mk.balance + (side === "buy" ? -amt : back), history: [...mk.history, priceOf(nextQ).map((v) => Math.round(v * 100))] })
    }
    const buyOpts = [1, 5, 10, 25]
    const f = (n: number) => (Math.round(n * 10) / 10).toString()
    return (
        <div className="space-y-3 bg-surface-2 px-4 py-3">
            <SegmentedControl label="Buy or sell" idPrefix={`mk-side-${i}`} value={side} onChange={(v) => { setSide(v); setAmt(v === "buy" ? 5 : -2) }} options={[{ value: "buy", label: "Buy" }, { value: "sell", label: "Sell", muted: held === 0 }]} />
            <div className="flex flex-wrap gap-2">
                {side === "buy"
                    ? buyOpts.map((c) => (
                          <Button key={c} size="sm" variant={amt === c ? "primary" : "secondary"} onClick={() => setAmt(c)}>
                              {c} cr
                          </Button>
                      ))
                    : [[-2, "Half"], [-1, "All"]].map(([v, l]) => (
                          <Button key={String(v)} size="sm" variant={amt === v ? "primary" : "secondary"} disabled={held === 0} onClick={() => setAmt(v as number)}>
                              {l}
                          </Button>
                      ))}
            </div>
            <p className="text-callout">
                {side === "buy"
                    ? `${amt} credits gets you ${f(buyShares)} shares (parts of a share are fine). ${mk.names[i]} goes ${Math.round(price[i] * 100)}% to ${Math.round(priceOf(nextQ)[i] * 100)}%.`
                    : held === 0
                      ? "You don't hold any shares to sell."
                      : `Sell ${f(sellShares)} of your ${f(held)} shares for ${f(back)} credits at today's price.`}
            </p>
            <Button fullWidth disabled={side === "buy" ? amt > mk.balance : held === 0} onClick={go}>
                {side === "buy" ? `Buy for ${amt} credits` : `Sell for ${f(back)} credits`}
            </Button>
        </div>
    )
}

function CategoryMarket({ title, names }: { title: string; names: string[] }) {
    const [mk, setMk] = useState<Mk>(() => initMk(names))
    const [open, setOpen] = useState<number | null>(null)
    const [adding, setAdding] = useState(false)
    const price = priceOf(mk.q)
    const addPerson = (name: string) => {
        const S = mk.q.reduce((t, v) => t + Math.exp(v / LIQ), 0)
        const qn = LIQ * Math.log((0.03 * S) / 0.97)
        setMk({ ...mk, names: [...mk.names, name], q: [...mk.q, qn], held: [...mk.held, 0], history: mk.history.map((r) => [...r, 3]) })
        setAdding(false)
    }
    const W = 320
    const H = 120
    const T = mk.history.length
    const x = (t: number) => 8 + (t * (W - 16)) / Math.max(1, T - 1)
    const y = (v: number) => H - 8 - (v / 60) * (H - 16)
    return (
        <div className="space-y-3">
            <Card>
                <div className="mb-2 flex items-center justify-between">
                    <p className="text-headline font-bold">{title}</p>
                    <Chip tone="gold">{Math.round(mk.balance * 10) / 10} credits</Chip>
                </div>
                <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Chance each nominee wins, over time" className="block h-auto w-full">
                    {[0, 20, 40, 60].map((g) => (
                        <line key={g} x1={8} x2={W - 8} y1={y(g)} y2={y(g)} className="stroke-sep" strokeWidth={1} />
                    ))}
                    {mk.names.map((n, i) => (
                        <polyline key={n} fill="none" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className={PEBBLE_STROKE[COLORS[i % COLORS.length]]} points={mk.history.map((r, t) => `${x(t)},${y(r[i])}`).join(" ")} />
                    ))}
                </svg>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                    {mk.names.map((n, i) => (
                        <span key={n} className="flex items-center gap-1.5 text-footnote text-label-2">
                            <span className={`size-2.5 rounded-full ${PEBBLE_CLASS[COLORS[i % COLORS.length]].bg}`} />
                            {n} {Math.round(price[i] * 100)}%
                        </span>
                    ))}
                </div>
            </Card>
            <Card className="!p-0 divide-y divide-sep overflow-hidden">
                {mk.names.map((n, i) => (
                    <div key={n}>
                        <ListRow
                            title={n}
                            subtitle={mk.held[i] > 0 ? `You hold ${Math.round(mk.held[i] * 10) / 10} shares` : `${Math.round(price[i] * 100)}c a share, pays 100c if it wins`}
                            leading={<MemberAvatar name={n} size={40} decorative />}
                            trailing={
                                <Button size="sm" variant={open === i ? "secondary" : "primary"} onClick={() => setOpen(open === i ? null : i)}>
                                    {open === i ? "Close" : "Trade"}
                                </Button>
                            }
                        />
                        {open === i && <TradePanel mk={mk} i={i} onDone={(next) => { setMk(next); setOpen(null) }} />}
                    </div>
                ))}
                <ListRow title="Someone's missing?" subtitle="Add a member. They start at 3%." onClick={() => setAdding(!adding)} trailing={<Plus aria-hidden className="size-5 text-label-2" />} />
                {adding && (
                    <div className="flex flex-wrap gap-2 bg-surface-2 px-4 py-3">
                        {MEMBERS.filter((m) => !mk.names.includes(m)).map((m) => (
                            <Button key={m} size="sm" variant="secondary" onClick={() => addPerson(m)}>
                                {m}
                            </Button>
                        ))}
                    </div>
                )}
            </Card>
        </div>
    )
}

function AddCategory({ onAdd }: { onAdd: (title: string, names: string[]) => void }) {
    const [title, setTitle] = useState("")
    const [picked, setPicked] = useState<string[]>([])
    const toggle = (m: string) => setPicked((p) => (p.includes(m) ? p.filter((x) => x !== m) : p.length < 3 ? [...p, m] : p))
    return (
        <Card>
            <p className="mb-3 text-headline font-bold">Add a category</p>
            <div className="space-y-3">
                <TextField label="Category" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Best Room" />
                <div>
                    <p className="mb-1.5 text-subhead font-bold text-label-2">Start with 3 people ({picked.length}/3)</p>
                    <div className="flex flex-wrap gap-2">
                        {MEMBERS.map((m) => (
                            <Button key={m} size="sm" variant={picked.includes(m) ? "primary" : "secondary"} onClick={() => toggle(m)}>
                                {m}
                            </Button>
                        ))}
                    </div>
                    <p className="mt-2 text-footnote text-label-2">Others can add more people later. Everyone starts at an even chance.</p>
                </div>
                <Button fullWidth disabled={!title.trim() || picked.length !== 3} onClick={() => onAdd(title.trim(), picked)}>
                    Create category
                </Button>
            </div>
        </Card>
    )
}

function Markets() {
    const [list, setList] = useState<{ title: string; names: string[] }[]>([])
    const [adding, setAdding] = useState(false)
    return (
        <div className="space-y-3">
            {list.length === 0 && (
                <Card>
                    <p className="text-callout font-bold">No categories yet</p>
                    <p className="text-footnote text-label-2">Add one and people can start trading on who wins it.</p>
                </Card>
            )}
            {list.map((m) => (
                <CategoryMarket key={m.title} title={m.title} names={m.names} />
            ))}
            {adding && <AddCategory onAdd={(title, names) => { setList([...list, { title, names }]); setAdding(false) }} />}
            <Button fullWidth variant={adding ? "secondary" : "primary"} icon={adding ? undefined : <Plus aria-hidden className="size-4" />} onClick={() => setAdding(!adding)}>
                {adding ? "Cancel" : "Add a category"}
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

function Faqs() {
    return (
        <Card className="!p-0 divide-y divide-sep overflow-hidden">
            <Faq q="How are the chances set?">
                <HowPrices />
            </Faq>
            <Faq q="Can I buy part of a share?">Yes. You pick how many credits to spend, even 1, and get however many shares that buys, like 2.3. A share pays 1 credit if the nominee wins, so partial shares pay out in proportion.</Faq>
            <Faq q="Can I sell?">Yes, any time trading is open. Sell half or all of what you hold and get credits back at today's price, which can be more or less than you paid.</Faq>
            <Faq q="Someone is missing from a category">Anyone can add a member from the category. They start at 3% and the price moves as people trade on them. The committee can remove a wrongly added person before voting results are known.</Faq>
        </Card>
    )
}

// Starting chance: half an even split, half each nominee's all-time win rate, so a proven winner starts ahead but nobody starts near 0 or 100.
const SEED = [
    { name: "Rickey", winRate: 31, nominations: 24 },
    { name: "Kadin", winRate: 22, nominations: 19 },
    { name: "Dakarai", winRate: 12, nominations: 17 },
]
const B = 40 // liquidity: bigger = prices move less per credit

function seedPrices() {
    const total = SEED.reduce((s, n) => s + n.winRate, 0)
    return SEED.map((n) => 0.5 * (1 / SEED.length) + 0.5 * (n.winRate / total))
}

// Logarithmic market maker: price_i = e^(q_i/B) / sum(e^(q_j/B)). Spending credits on one nominee buys shares until the cost matches.
function afterBuy(start: number[], who: number, credits: number) {
    const q0 = start.map((p) => B * Math.log(p))
    const cost = (q: number[]) => B * Math.log(q.reduce((s, v) => s + Math.exp(v / B), 0))
    const base = cost(q0)
    let lo = 0
    let hi = credits * 100 // shares; a share pays 1 credit (100c)
    for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2
        const q = q0.map((v, i2) => (i2 === who ? v + mid : v))
        if (cost(q) - base < credits) lo = mid
        else hi = mid
    }
    const q = q0.map((v, i) => (i === who ? v + lo : v))
    const sum = q.reduce((s, v) => s + Math.exp(v / B), 0)
    return { shares: lo, prices: q.map((v) => Math.exp(v / B) / sum) }
}

function HowPrices() {
    const start = seedPrices()
    const [spend, setSpend] = useState(10)
    const res = afterBuy(start, 0, spend)
    const pct = (p: number) => `${Math.round(p * 100)}%`
    return (
        <div>
            <p className="mb-3">Every nominee starts from our guess. After that, only trading moves the price.</p>
            <p className="text-subhead font-bold">1. Starting chance</p>
            <p className="mb-2 text-footnote text-label-2">Half an even split, half their all-time win rate. A past winner starts ahead, but nobody starts near 0% or 100%.</p>
            <Card className="!bg-surface-2 !p-0 divide-y divide-sep overflow-hidden">
                {SEED.map((n, i) => (
                    <ListRow key={n.name} title={n.name} subtitle={`${n.winRate}% all-time win rate · ${n.nominations} noms`} trailing={<span className="text-callout font-bold">{pct(start[i])}</span>} />
                ))}
            </Card>
            <p className="mt-4 text-subhead font-bold">2. Buying moves it</p>
            <p className="mb-2 text-footnote text-label-2">The more credits go on a nominee, the higher their price. The first credits move it most; each extra credit moves it less. Try it on Rickey:</p>
            <div className="flex items-center justify-between rounded-control bg-surface-2 px-2 py-1.5">
                <Button size="sm" variant="secondary" aria-label="Spend less" onClick={() => setSpend((v) => Math.max(5, v - 5))} icon={<Minus aria-hidden className="size-4" />} />
                <span className="text-title-3 font-bold">{spend} credits</span>
                <Button size="sm" variant="secondary" aria-label="Spend more" onClick={() => setSpend((v) => Math.min(100, v + 5))} icon={<Plus aria-hidden className="size-4" />} />
            </div>
            <p className="mt-2 text-callout">
                Rickey {pct(start[0])} to <b>{pct(res.prices[0])}</b>. You get {res.shares.toFixed(1)} shares. If he wins they pay {Math.round(res.shares)} credits back.
            </p>
            <p className="mt-1 text-footnote text-label-2">
                Kadin drops to {pct(res.prices[1])}, Dakarai to {pct(res.prices[2])}. They always add up to 100%.
            </p>
            <p className="mt-4 text-subhead font-bold">3. Over/unders</p>
            <p className="text-footnote text-label-2">Same math with two sides. A line starts at 50/50, or at our guess from past seasons for wins and noms lines. A member-made line starts at 50/50.</p>
        </div>
    )
}

type Metric = "share" | "votes" | "wins" | "turnout" | "own"
type Line = { id: string; title: string; metric: Metric; line: number; unit: string; settles: string; by?: string; q: number[] }
const METRICS: { value: Metric; label: string; unit: string; step: number; start: number; settles: string }[] = [
    { value: "share", label: "Vote share", unit: "%", step: 5, start: 40, settles: "Settles from the votes when results are revealed" },
    { value: "votes", label: "Votes", unit: " votes", step: 1, start: 4, settles: "Settles from the votes when results are revealed" },
    { value: "turnout", label: "Voters in a category", unit: " voters", step: 1, start: 12, settles: "Settles from the votes when results are revealed" },
    { value: "wins", label: "Awards won", unit: " wins", step: 1, start: 2, settles: "Settles from the results when they are revealed" },
    { value: "own", label: "My own", unit: "", step: 1, start: 5, settles: "The committee enters the real number after the ceremony" },
]
const CATS: Record<string, string[]> = {
    "Best Room": ["Rickey", "Kadin", "Dakarai", "Langston"],
    "Coldest Takes": ["Anthony", "Micah", "Kadin"],
    "Worst D&D Player": ["Jonathan", "John Sampson", "Rickey"],
}
const LINES: Line[] = [
    { id: "l1", title: "Rickey's vote share in Best Room", metric: "share", line: 40, unit: "%", settles: METRICS[0].settles, q: [4, 0] },
    { id: "l2", title: "Kadin's votes in Coldest Takes", metric: "votes", line: 4.5, unit: " votes", settles: METRICS[1].settles, q: [0, 3] },
    { id: "l3", title: "Voters in Worst D&D Player", metric: "turnout", line: 12.5, unit: " voters", settles: METRICS[2].settles, q: [0, 0] },
    { id: "l4", title: "Anthony's awards this season", metric: "wins", line: 1.5, unit: " wins", settles: METRICS[3].settles, q: [6, 0], by: "Samp" },
]

function LineRow({ l: l0 }: { l: Line }) {
    const [l, setL] = useState(l0)
    const [side, setSide] = useState<0 | 1 | null>(null)
    const [amt, setAmt] = useState(5)
    const price = priceOf(l.q)
    const shares = side === null ? 0 : sharesFor(l.q, side, amt)
    const f = (n: number) => (Math.round(n * 10) / 10).toString()
    return (
        <Card>
            <p className="text-callout font-bold">{l.title}</p>
            <p className="mb-3 text-footnote text-label-2">
                Line {l.line}
                {l.unit} · {l.settles}
                {l.by ? ` · made by ${l.by}` : ""}
            </p>
            <div className="grid grid-cols-2 gap-2">
                <Button size="md" variant={side === 0 ? "primary" : "secondary"} onClick={() => setSide(side === 0 ? null : 0)}>
                    Over {Math.round(price[0] * 100)}c
                </Button>
                <Button size="md" variant={side === 1 ? "primary" : "secondary"} onClick={() => setSide(side === 1 ? null : 1)}>
                    Under {Math.round(price[1] * 100)}c
                </Button>
            </div>
            {side !== null && (
                <div className="mt-3 space-y-3">
                    <div className="flex flex-wrap gap-2">
                        {[1, 5, 10, 25].map((c) => (
                            <Button key={c} size="sm" variant={amt === c ? "primary" : "secondary"} onClick={() => setAmt(c)}>
                                {c} cr
                            </Button>
                        ))}
                    </div>
                    <p className="text-callout">
                        {amt} credits on the {side === 0 ? "over" : "under"} gets you {f(shares)} shares. Each pays 1 credit if you're right.
                    </p>
                    <Button
                        fullWidth
                        onClick={() => {
                            setL({ ...l, q: withQ(l.q, side, shares) })
                            setSide(null)
                        }}
                    >
                        Buy for {amt} credits
                    </Button>
                </div>
            )}
        </Card>
    )
}

function CreateLine({ onPost }: { onPost: (l: Line) => void }) {
    const [metric, setMetric] = useState<Metric>("share")
    const m = METRICS.find((x) => x.value === metric)!
    const [cat, setCat] = useState("Best Room")
    const [who, setWho] = useState(CATS["Best Room"][0])
    const [n, setN] = useState(m.start)
    const [own, setOwn] = useState("")
    const pick = (v: Metric) => {
        setMetric(v)
        setN(METRICS.find((x) => x.value === v)!.start)
    }
    const whoNeeded = metric === "share" || metric === "votes" || metric === "wins"
    const catNeeded = metric !== "wins" && metric !== "own"
    const title =
        metric === "share" ? `${who}'s vote share in ${cat}` : metric === "votes" ? `${who}'s votes in ${cat}` : metric === "turnout" ? `Voters in ${cat}` : metric === "wins" ? `${who}'s awards this season` : own.trim()
    const half = metric === "share" ? n : n + 0.5
    return (
        <Card>
            <p className="mb-3 text-headline font-bold">Make a line</p>
            <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                    {METRICS.map((x) => (
                        <Button key={x.value} size="sm" variant={metric === x.value ? "primary" : "secondary"} onClick={() => pick(x.value)}>
                            {x.label}
                        </Button>
                    ))}
                </div>
                {catNeeded && (
                    <label className="block">
                        <span className="mb-1.5 block text-subhead font-bold text-label-2">Category on the ballot</span>
                        <select className="h-13 w-full rounded-control bg-surface-2 px-4 text-body text-label" value={cat} onChange={(e) => { setCat(e.target.value); setWho(CATS[e.target.value][0]) }}>
                            {Object.keys(CATS).map((c) => (
                                <option key={c}>{c}</option>
                            ))}
                        </select>
                    </label>
                )}
                {whoNeeded && (
                    <label className="block">
                        <span className="mb-1.5 block text-subhead font-bold text-label-2">{metric === "wins" ? "Who" : "Nominee"}</span>
                        <select className="h-13 w-full rounded-control bg-surface-2 px-4 text-body text-label" value={who} onChange={(e) => setWho(e.target.value)}>
                            {(metric === "wins" ? MEMBERS : CATS[cat]).map((c) => (
                                <option key={c}>{c}</option>
                            ))}
                        </select>
                    </label>
                )}
                {metric === "own" && <TextField label="Your question" value={own} onChange={(e) => setOwn(e.target.value)} placeholder="How many times will Langston cry?" />}
                <div>
                    <p className="mb-1.5 text-subhead font-bold text-label-2">Line</p>
                    <div className="flex items-center justify-between rounded-control bg-surface-2 px-2 py-1.5">
                        <Button size="sm" variant="secondary" aria-label="Lower the line" onClick={() => setN((v) => Math.max(0, v - m.step))} icon={<Minus aria-hidden className="size-4" />} />
                        <span className="text-title-2 font-bold">
                            {half}
                            {m.unit}
                        </span>
                        <Button size="sm" variant="secondary" aria-label="Raise the line" onClick={() => setN((v) => v + m.step)} icon={<Plus aria-hidden className="size-4" />} />
                    </div>
                </div>
                <p className="text-footnote text-label-2">
                    Over wins if the number is above {half}
                    {m.unit}. {m.settles}. Starts at 50/50.
                </p>
                <Button fullWidth disabled={!title} onClick={() => onPost({ id: `n${Date.now()}`, title, metric, line: half, unit: m.unit, settles: m.settles, by: "you", q: [0, 0] })}>
                    Post line
                </Button>
            </div>
        </Card>
    )
}

function MakeLine({ desktop, onPost }: { desktop?: boolean; onPost: (l: Line) => void }) {
    const [open, setOpen] = useState(false)
    return (
        <div className={`space-y-3 ${desktop ? "col-span-2" : ""}`}>
            {open && (
                <CreateLine
                    onPost={(l) => {
                        onPost(l)
                        setOpen(false)
                    }}
                />
            )}
            <Button fullWidth variant={open ? "secondary" : "primary"} icon={open ? undefined : <Plus aria-hidden className="size-4" />} onClick={() => setOpen(!open)}>
                {open ? "Cancel" : "Make a line"}
            </Button>
        </div>
    )
}

function Locked() {
    return (
        <Card>
            <p className="text-callout font-bold">Submit your ballot to trade</p>
            <p className="text-footnote text-label-2">Prices are visible. Trading unlocks once you submit. It closes before the ceremony.</p>
        </Card>
    )
}

function Balance() {
    return (
        <div className="flex items-center justify-between">
            <p className="text-title-2 font-bold">Markets</p>
            <Chip tone="gold">100 credits</Chip>
        </div>
    )
}

function Tabs({ children }: { children: (tab: string) => ReactNode }) {
    const [tab, setTab] = useState("cats")
    return (
        <div className="space-y-3">
            <SegmentedControl
                label="Markets"
                idPrefix="mk-tab"
                value={tab}
                onChange={setTab}
                options={[
                    { value: "cats", label: "Categories" },
                    { value: "lines", label: "Over/under" },
                    { value: "board", label: "Leaderboard" },
                ]}
            />
            {children(tab)}
        </div>
    )
}

const BOARD = [
    ["Dakarai", 168],
    ["Anthony", 141],
    ["Rickey", 118],
    ["Micah", 100],
    ["Langston", 62],
] as const

function Board() {
    return (
        <Card className="!p-0 divide-y divide-sep overflow-hidden">
            {BOARD.map(([name, cr], i) => (
                <ListRow key={name} title={`${i + 1}. ${name}`} leading={<MemberAvatar name={name} size={40} decorative />} trailing={<span className="text-callout font-bold">{cr} cr</span>} />
            ))}
        </Card>
    )
}

function Lines({ desktop }: { desktop?: boolean }) {
    const [list, setList] = useState<Line[]>(LINES)
    return (
        <div className={desktop ? "grid grid-cols-2 gap-3" : "space-y-3"}>
            {list.map((l) => (
                <LineRow key={l.id} l={l} />
            ))}
            <MakeLine desktop={desktop} onPost={(l) => setList([l, ...list])} />
        </div>
    )
}

function Content({ tab, desktop }: { tab: string; desktop?: boolean }) {
    if (tab === "board") return <Board />
    if (tab === "lines") return <Lines desktop={desktop} />
    return (
        <div className="space-y-3">
            <Locked />
            <Markets />
            <Faqs />
        </div>
    )
}

export default function MarketsMock() {
    return (
        <div className="min-h-dvh space-y-8 bg-bg p-6 text-label">
            <p className="text-title-2 font-bold">Markets mock (dev only)</p>
            <div className="min-w-0">
                <p className="mb-2 text-footnote text-label-2">Desktop: Markets page (after submitting, trading is open; the grey card is what you see before)</p>
                <div className="mx-auto max-w-3xl rounded-card border border-sep bg-bg p-6">
                    <div className="space-y-3">
                        <Balance />
                        <Tabs>{(tab) => <Content tab={tab} desktop />}</Tabs>
                    </div>
                </div>
            </div>
            <div className="min-w-0">
                <p className="mb-2 text-footnote text-label-2">App: same page on a phone</p>
                <div className="mx-auto w-[390px] max-w-full overflow-hidden rounded-[2.5rem] border-4 border-sep bg-bg" style={{ transform: "translateZ(0)" }}>
                    <div className="h-[780px] space-y-3 overflow-y-auto px-4 pt-10 pb-4">
                        <Balance />
                        <Tabs>{(tab) => <Content tab={tab} />}</Tabs>
                    </div>
                    <TabBar active={null} />
                </div>
            </div>
        </div>
    )
}
