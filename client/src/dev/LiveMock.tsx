import { useEffect, useRef, useState } from "react"
import { Confetti } from "../components/live/Confetti"
import { WinnerReveal } from "../components/live/WinnerReveal"
import { LiveBanner } from "../components/live/LiveBanner"
import { LiveBars } from "../components/live/LiveBars"
import { LiveVoteCard } from "../components/live/LiveVoteCard"
import { leaders, type LiveNominee, type LiveVote } from "../components/live/liveRound"
import { Button } from "../ui/Button"
import { Card } from "../ui/Card"
import { SegmentedControl } from "../ui/SegmentedControl"
import { TabBar } from "../ui/TabBar"

// Mock roster: all 14 members (names other than the four known ones are placeholders).
const NAMES = ["Rickey", "Kadin", "Dakarai", "Anthony", "Jordan", "Maya", "Chris", "Dre", "Tasha", "Marcus", "Imani", "Devin", "Keisha", "Terrence"]
const MEMBERS: LiveNominee[] = NAMES.map((name, i) => ({ id: `m${i + 1}`, name }))
const nameOf = (id: string) => MEMBERS.find((m) => m.id === id)?.name ?? id
const BALLOT = "Ceremony Live Ballot"
const CEREMONY = "Fri Dec 4, 3:00 PM ET"
const COMMITTEE_ME = "m1"
const MEMBER_ME = "m3"

type Mode = "everyone" | "preset" | "group"
type Cat = { id: string; name: string; mode: Mode; options?: LiveNominee[]; size?: number }
const CATS: Cat[] = [
    { id: "c1", name: "Most Likely to Be Late to Their Own Wedding", mode: "everyone" },
    { id: "c2", name: "Best Group Chat Moment", mode: "preset", options: ["Gas Station Sushi", "The Couch Incident", "Kadin's Toast", "Group Chat Meltdown"].map((name, i) => ({ id: `p${i}`, name })) },
    { id: "c3", name: "Best Duo", mode: "group", size: 2 },
]
const MODE_LABEL: Record<Mode, string> = { everyone: "Everyone", preset: "Preset options", group: "Groups of 2" }

type Ballot = "none" | "scheduled" | "live" | "closed"
type CatState = "waiting" | "voting" | "done"
type Votes = Record<string, LiveVote[]>

const groupName = (key: string) => key.split("|").map(nameOf).join(" + ")
/** Bars for a category: the members, the preset options, or whichever groups people have made so far. */
const nomineesFor = (c: Cat, votes: LiveVote[]): LiveNominee[] =>
    c.mode === "everyone" ? MEMBERS : c.mode === "preset" ? c.options! : [...new Set(votes.map((v) => v.nominee))].map((k) => ({ id: k, name: groupName(k) }))
/** What this voter can pick: never themselves (or a group they'd be in). */
const candidatesFor = (c: Cat, me: string): LiveNominee[] => (c.mode === "preset" ? c.options! : MEMBERS.filter((m) => m.id !== me))
const randomVote = (c: Cat, voter: string): string => {
    const pool = candidatesFor(c, voter)
    if (c.mode !== "group") return pool[Math.floor(Math.random() * pool.length)].id
    const a = [...pool].sort(() => Math.random() - 0.5).slice(0, c.size)
    return a.map((m) => m.id).sort().join("|")
}
const votersOf = (v: LiveVote[]) => new Set(v.map((x) => x.voter)).size

function Phone({ children, tab }: { children: React.ReactNode; tab: "home" | "ballots" }) {
    return (
        <div className="mx-auto w-[390px] max-w-full overflow-hidden rounded-card border border-sep bg-bg">
            <div className="h-[760px] space-y-4 overflow-y-auto p-4">{children}</div>
            <TabBar active={tab} />
        </div>
    )
}

/** Committee-only projector view (/live): big bars, counter, winner and confetti. */
function BigScreen({ ballot, cat, state, votes, onStop, replay }: { ballot: Ballot; cat: Cat | null; state: CatState; votes: LiveVote[]; onStop: () => void; replay: number }) {
    if (ballot === "none" || ballot === "scheduled") return <p className="py-16 text-center text-title-3 text-label-2">{ballot === "scheduled" ? `Starts with the ceremony, ${CEREMONY}.` : "No live ballot yet. Set one up in Ballots."}</p>
    if (!cat) return <p className="py-16 text-center text-title-3 text-label-2">{ballot === "closed" ? "That's the ballot. Thanks everyone." : "Next category coming up."}</p>
    const noms = nomineesFor(cat, votes)
    const done = state === "done"
    const win = leaders(noms, votes)
    return (
        <div className="relative min-h-[620px] space-y-4 overflow-hidden">
            {done && win.length > 0 && (
                <WinnerReveal
                    key={`${cat.id}-${replay}`}
                    name={win.map((w) => w.name).join(" & ")}
                    category={cat.name}
                    faces={win.flatMap((w) => w.id.split("|").map((id) => ({ id, name: nameOf(id) === id ? w.name : nameOf(id), photo: null })))}
                />
            )}
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="text-footnote font-bold text-danger">{done ? "Winner" : "Live voting now"}</p>
                    <h2 className="text-title-1 font-display">{done && win.length ? win.map((w) => w.name).join(" & ") : cat.name}</h2>
                    <p className="text-callout text-label-2">{done ? (win.length > 1 ? `Tie. ${cat.name}` : cat.name) : `${BALLOT} · ${MODE_LABEL[cat.mode]}`}</p>
                </div>
                <span className="shrink-0 rounded-control bg-surface px-3 py-1 text-callout font-bold tabular-nums">{votersOf(votes)} of {MEMBERS.length} voted</span>
            </div>
            {noms.length ? <LiveBars nominees={noms} votes={votes} done={done} layout="columns" /> : <p className="py-16 text-center text-title-3 text-label-2">Waiting for the first vote.</p>}
            {!done && <Button variant="secondary" onClick={onStop}>Stop and declare winner</Button>}
        </div>
    )
}

/** A member's live screen: vote card only. Results stay on /live until the round is over. */
function LivePhoneScreen({ me, ballot, cat, state, votes, onVote, back }: { me: string; ballot: Ballot; cat: Cat | null; state: CatState; votes: LiveVote[]; onVote: (id: string) => void; back: () => void }) {
    const mine = votes.find((v) => v.voter === me)?.nominee ?? null
    const done = state === "done"
    const win = cat ? leaders(nomineesFor(cat, votes), votes) : []
    return (
        <div className="space-y-4">
            <button type="button" onClick={back} className="min-h-11 cursor-pointer text-callout text-accent">‹ Home</button>
            {!cat ? (
                <Card><p className="text-headline">{ballot === "closed" ? "The live ballot is over." : "Next category coming up."}</p></Card>
            ) : (
                <>
                    <div>
                        <p className="text-footnote font-bold text-danger">{done ? "Final result" : "Live voting now"}</p>
                        <h2 className="text-title-2">{cat.name}</h2>
                    </div>
                    {done && win.length > 0 && (
                        <div className="relative overflow-hidden rounded-card bg-surface p-4">
                            <Confetti count={40} />
                            <p className="text-footnote text-label-2">{win.length > 1 ? "Tie" : "Winner"}</p>
                            <p className="text-title-1 font-display">{win.map((w) => w.name).join(" & ")}</p>
                        </div>
                    )}
                    <LiveVoteCard key={cat.id} nominees={candidatesFor(cat, me)} myVote={mine} done={done} onVote={onVote} groupSize={cat.mode === "group" ? cat.size : undefined} />
                    {!done && mine && <p className="text-center text-footnote text-label-2">Results show on the big screen when voting ends.</p>}
                </>
            )}
        </div>
    )
}

function HomeScreen({ me, committee, ballot, cat, state, votes, onOpen, onOpenScreen, onManage }: { me: string; committee: boolean; ballot: Ballot; cat: Cat | null; state: CatState; votes: LiveVote[]; onOpen: () => void; onOpenScreen: () => void; onManage: () => void }) {
    return (
        <div className="space-y-4">
            <p className="text-title-1 font-display">Home</p>
            {ballot === "live" && cat && state === "voting" && <LiveBanner ballot={BALLOT} category={cat.name} voted={votersOf(votes)} members={MEMBERS.length} youVoted={votes.some((v) => v.voter === me)} onOpen={onOpen} />}
            {ballot === "live" && !(cat && state === "voting") && (
                <Card>
                    <button type="button" onClick={onOpen} className="min-h-11 w-full cursor-pointer text-left">
                        <span className="block text-footnote font-bold text-danger">Live ballot is on</span>
                        <span className="block text-headline">{cat ? "See who won" : "Next category coming up"}</span>
                    </button>
                </Card>
            )}
            {committee && (
                <Card>
                    <p className="text-footnote font-bold text-label-2">Committee</p>
                    <p className="text-callout">{ballot === "none" ? "No live ballot yet." : ballot === "scheduled" ? `Live ballot scheduled for ${CEREMONY}.` : ballot === "live" ? "Your live ballot is running. You can vote too." : "Live ballot closed."}</p>
                    <div className="mt-3 space-y-2">
                        {ballot === "live" && <Button fullWidth onClick={onOpenScreen}>Open /live</Button>}
                        <Button fullWidth variant="secondary" onClick={onManage}>{ballot === "none" ? "Set up a live ballot" : "Manage live ballot"}</Button>
                    </div>
                </Card>
            )}
            <Card><p className="text-callout text-label-2">Rest of Home goes here.</p></Card>
        </div>
    )
}

type StartMode = "ceremony" | "hand"

/** Committee, in Ballots: build a live ballot (same nominee modes as any ballot), schedule or prefire it, then run it category by category. */
function LiveBallotAdmin({ ballot, startMode, setStartMode, cats, effState, onSchedule, onGoLive, onOpenCat, onStopCat, onEnd }: {
    ballot: Ballot
    startMode: StartMode
    setStartMode: (m: StartMode) => void
    cats: Cat[]
    effState: (c: Cat) => CatState
    onSchedule: () => void
    onGoLive: () => void
    onOpenCat: (id: string) => void
    onStopCat: (id: string) => void
    onEnd: () => void
}) {
    const anyVoting = cats.some((c) => effState(c) === "voting")
    const allDone = cats.every((c) => effState(c) === "done")
    return (
        <div className="space-y-4">
            <p className="text-title-1 font-display">Ballots</p>
            <Card>
                <p className="text-footnote font-bold text-label-2">{ballot === "none" ? "New ballot" : BALLOT}</p>
                {ballot === "none" && (
                    <div className="mt-2 space-y-3">
                        <SegmentedControl idPrefix="lt" label="Ballot type" value="live" options={[{ value: "std", label: "Standard" }, { value: "live", label: "Live" }]} onChange={() => {}} />
                        <p className="text-callout text-label-2">Live ballots have no open and close dates. You run them from your phone, one category at a time.</p>
                        <p className="text-footnote font-bold">Starts</p>
                        <SegmentedControl idPrefix="ls" label="When it starts" value={startMode} options={[{ value: "ceremony", label: "With the ceremony" }, { value: "hand", label: "By hand" }]} onChange={(v) => setStartMode(v as StartMode)} />
                        <p className="text-footnote text-label-2">{startMode === "ceremony" ? `Goes live on its own at ${CEREMONY}. Categories still open one at a time.` : "Stays scheduled until you press Go live."}</p>
                    </div>
                )}
                {ballot === "scheduled" && <p className="mt-1 text-callout text-label-2">{startMode === "ceremony" ? `Scheduled: goes live at ${CEREMONY}.` : "Scheduled: waiting for you to go live."}</p>}
                {ballot === "live" && <p className="mt-1 text-callout text-danger">Live now</p>}
                {ballot === "closed" && <p className="mt-1 text-callout text-label-2">Closed. Winners were added to results and stats.</p>}
            </Card>
            <ul className="space-y-2">
                {cats.map((c, i) => {
                    const st = effState(c)
                    const next = ballot === "live" && st === "waiting" && !anyVoting && cats.slice(0, i).every((x) => effState(x) === "done")
                    return (
                        <li key={c.id}>
                            <Card>
                                <div className="flex items-center gap-3">
                                    <div className="min-w-0 flex-1">
                                        <p className="text-callout font-bold">{c.name}</p>
                                        <p className="text-footnote text-label-2">{MODE_LABEL[c.mode]}{ballot === "live" ? ` · ${st === "voting" ? "Voting now" : st === "done" ? "Done" : "Waiting"}` : ""}</p>
                                    </div>
                                    {ballot === "live" && next && <Button size="sm" onClick={() => onOpenCat(c.id)}>Open voting</Button>}
                                    {ballot === "live" && st === "voting" && <Button size="sm" variant="secondary" onClick={() => onStopCat(c.id)}>Stop</Button>}
                                </div>
                            </Card>
                        </li>
                    )
                })}
            </ul>
            {ballot === "none" && (
                <div className="space-y-2">
                    <Button fullWidth variant="secondary" onClick={onSchedule}>Save and schedule</Button>
                    <Button fullWidth onClick={onGoLive}>Go live now</Button>
                    <p className="text-footnote text-label-2">Go live now starts it early, before the ceremony. You still open each category yourself.</p>
                </div>
            )}
            {ballot === "scheduled" && <Button fullWidth onClick={onGoLive}>Go live now (start early)</Button>}
            {ballot === "live" && <Button fullWidth variant="secondary" disabled={!allDone} onClick={onEnd}>{allDone ? "End live ballot" : "Finish every category to end"}</Button>}
        </div>
    )
}

/** Dev-only mock of live ballots: the committee-only /live screen, the committee phone (set up, start early, run) and a member phone. */
export default function LiveMock() {
    const [ballot, setBallot] = useState<Ballot>("none")
    const [startMode, setStartMode] = useState<StartMode>("ceremony")
    const [stateOf, setStateOf] = useState<Record<string, CatState>>({})
    const [votes, setVotes] = useState<Votes>({})
    const [auto, setAuto] = useState(false)
    const [cScreen, setCScreen] = useState<"home" | "live" | "ballots">("home")
    const [mScreen, setMScreen] = useState<"home" | "live">("home")
    const [replay, setReplay] = useState(0)

    const effState = (c: Cat): CatState => {
        const s = stateOf[c.id] ?? "waiting"
        return s === "voting" && votersOf(votes[c.id] ?? []) >= MEMBERS.length ? "done" : s
    }
    // the screen shows the category being voted on, else the one that just finished
    const cat = CATS.find((c) => effState(c) === "voting") ?? [...CATS].reverse().find((c) => effState(c) === "done") ?? null
    const state = cat ? effState(cat) : "waiting"
    const cv = cat ? (votes[cat.id] ?? []) : []

    const cast = (voter: string, nominee: string) => {
        if (!cat || ballot !== "live" || state !== "voting" || cv.some((v) => v.voter === voter)) return
        setVotes((all) => ({ ...all, [cat.id]: [...(all[cat.id] ?? []), { voter, nominee }] }))
    }
    const randomOther = () => {
        if (!cat) return
        const left = MEMBERS.find((m) => m.id !== COMMITTEE_ME && m.id !== MEMBER_ME && !cv.some((v) => v.voter === m.id))
        if (left) cast(left.id, randomVote(cat, left.id))
    }
    const ref = useRef(randomOther)
    ref.current = randomOther
    useEffect(() => {
        if (!auto) return
        const t = window.setInterval(() => ref.current(), 700)
        return () => window.clearInterval(t)
    }, [auto])

    const set = (id: string, s: CatState) => setStateOf((o) => ({ ...o, [id]: s }))
    const reset = () => {
        setBallot("none")
        setStateOf({})
        setVotes({})
        setAuto(false)
        setCScreen("home")
        setMScreen("home")
    }
    const stopCat = (id: string) => set(id, "done")
    const phones = { ballot, cat, state }
    return (
        <div className="min-h-dvh bg-surface-2 p-6">
            <div className="mx-auto max-w-6xl space-y-6">
                <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-title-1 font-bold">Live ballot mock</h1>
                    <Button variant="secondary" disabled={ballot !== "scheduled" || startMode !== "ceremony"} onClick={() => setBallot("live")}>Ceremony starts (3:00 PM)</Button>
                    <Button variant="secondary" onClick={() => setAuto(!auto)}>{auto ? "Pause other voters" : "Other 12 vote (auto)"}</Button>
                    <Button variant="secondary" onClick={randomOther}>One more vote</Button>
                    <Button variant="secondary" onClick={() => setReplay((n) => n + 1)}>Replay winner moment</Button>
                    <Button variant="secondary" onClick={reset}>Reset</Button>
                </div>

                <section className="space-y-2">
                    <h2 className="text-headline font-bold">/live (committee only, projector)</h2>
                    <Card><BigScreen ballot={ballot} cat={cat} state={state} votes={cv} onStop={() => cat && stopCat(cat.id)} replay={replay} /></Card>
                </section>

                <div className="grid gap-8 lg:grid-cols-2">
                    <section className="space-y-2">
                        <h2 className="text-headline font-bold">Committee phone (Rickey)</h2>
                        <Phone tab={cScreen === "ballots" ? "ballots" : "home"}>
                            {cScreen === "ballots" ? (
                                <LiveBallotAdmin
                                    ballot={ballot}
                                    startMode={startMode}
                                    setStartMode={setStartMode}
                                    cats={CATS}
                                    effState={effState}
                                    onSchedule={() => setBallot("scheduled")}
                                    onGoLive={() => setBallot("live")}
                                    onOpenCat={(id) => set(id, "voting")}
                                    onStopCat={stopCat}
                                    onEnd={() => setBallot("closed")}
                                />
                            ) : cScreen === "home" ? (
                                <HomeScreen me={COMMITTEE_ME} committee {...phones} votes={cv} onOpen={() => setCScreen("live")} onOpenScreen={() => window.scrollTo({ top: 0, behavior: "smooth" })} onManage={() => setCScreen("ballots")} />
                            ) : (
                                <LivePhoneScreen me={COMMITTEE_ME} {...phones} votes={cv} onVote={(id) => cast(COMMITTEE_ME, id)} back={() => setCScreen("home")} />
                            )}
                        </Phone>
                    </section>
                    <section className="space-y-2">
                        <h2 className="text-headline font-bold">Member phone (Dakarai)</h2>
                        <Phone tab="home">
                            {mScreen === "home" ? (
                                <HomeScreen me={MEMBER_ME} committee={false} {...phones} votes={cv} onOpen={() => setMScreen("live")} onOpenScreen={() => {}} onManage={() => {}} />
                            ) : (
                                <LivePhoneScreen me={MEMBER_ME} {...phones} votes={cv} onVote={(id) => cast(MEMBER_ME, id)} back={() => setMScreen("home")} />
                            )}
                        </Phone>
                    </section>
                </div>
            </div>
        </div>
    )
}
