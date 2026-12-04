import { useState } from "react"
import { Plus, X } from "lucide-react"
import { fetchLiveAdmin, liveCloseCategory, liveCreate, liveDiscard, liveEnd, liveGoLive, liveOpenCategory, livePublish, type LiveAdmin, type LiveMode, type NewLiveCategory } from "../../api/live"
import { formatCeremony } from "../../lib/ceremony"
import { usePoll } from "../../lib/live/usePoll"
import { Button } from "../../ui/Button"
import { buttonClasses } from "../../ui/logic/variants"
import { Card } from "../../ui/Card"
import { useConfirm } from "../../ui/ConfirmProvider"
import { ErrorState } from "../../ui/ErrorState"
import { Screen } from "../../ui/Screen"
import { SegmentedControl } from "../../ui/SegmentedControl"
import { Skeleton } from "../../ui/Skeleton"
import { TextField } from "../../ui/TextField"
import { useToast } from "../../ui/Toast"

type Draft = { name: string; mode: LiveMode; size: number; options: string }
const blank = (): Draft => ({ name: "", mode: "everyone", size: 2, options: "" })
const MODES: { value: LiveMode; label: string }[] = [
    { value: "everyone", label: "Everyone" },
    { value: "preset", label: "Preset" },
    { value: "group", label: "Group" },
]
const modeLabel = (c: { mode: LiveMode; group_size: number | null; options: string[] }) => (c.mode === "everyone" ? "Everyone" : c.mode === "group" ? `Groups of ${c.group_size ?? 2}` : `${c.options.length} preset options`)
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean)

/** The form to pre-make a live ballot. Same nominee modes as a normal ballot; no open and close dates. */
function Builder({ onDone }: { onDone: () => void }) {
    const toast = useToast()
    const [name, setName] = useState("Ceremony live ballot")
    const [startMode, setStartMode] = useState<"ceremony" | "hand">("ceremony")
    const [cats, setCats] = useState<Draft[]>([blank()])
    const [busy, setBusy] = useState(false)
    const patch = (i: number, p: Partial<Draft>) => setCats((cs) => cs.map((c, j) => (j === i ? { ...c, ...p } : c)))
    const problem = !name.trim() ? "Name the ballot." : cats.some((c) => !c.name.trim()) ? "Every category needs a name." : cats.some((c) => c.mode === "preset" && lines(c.options).length < 2) ? "A preset category needs at least two options, one per line." : null

    const save = async (goLive: boolean) => {
        if (problem) return toast.show(problem)
        setBusy(true)
        try {
            const body: NewLiveCategory[] = cats.map((c) => ({ name: c.name.trim(), mode: c.mode, ...(c.mode === "group" ? { group_size: c.size } : {}), ...(c.mode === "preset" ? { options: lines(c.options) } : {}) }))
            const id = await liveCreate(name.trim(), startMode, body)
            if (goLive) await liveGoLive(id)
            onDone()
        } catch (e) {
            toast.show((e as Error).message)
        } finally {
            setBusy(false)
        }
    }

    return (
        <div className="space-y-4">
            <Card>
                <div className="space-y-3">
                    <TextField label="Ballot name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
                    <div>
                        <p className="mb-1.5 text-subhead font-bold text-label-2">Starts</p>
                        <SegmentedControl idPrefix="live-start" label="When it starts" value={startMode} options={[{ value: "ceremony", label: "With the ceremony" }, { value: "hand", label: "By hand" }]} onChange={setStartMode} />
                        <p className="mt-1 text-footnote text-label-2">{startMode === "ceremony" ? "Goes live on its own when the ceremony starts. You still open each category yourself." : "Stays scheduled until you press Go live."}</p>
                    </div>
                </div>
            </Card>
            <p className="text-footnote text-label-2">Members never see this list or how many categories there are. They only see the one that's open.</p>
            {cats.map((c, i) => (
                <Card key={i}>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <p className="text-footnote font-bold text-label-2">Category {i + 1}</p>
                            {cats.length > 1 && (
                                <button type="button" aria-label={`Remove category ${i + 1}`} onClick={() => setCats((cs) => cs.filter((_, j) => j !== i))} className="grid size-11 cursor-pointer place-items-center">
                                    <X aria-hidden className="size-5" />
                                </button>
                            )}
                        </div>
                        <TextField label="Category name" value={c.name} onChange={(e) => patch(i, { name: e.target.value })} maxLength={120} />
                        <SegmentedControl idPrefix={`live-mode-${i}`} label="Who can be picked" value={c.mode} options={MODES} onChange={(mode) => patch(i, { mode })} />
                        {c.mode === "group" && (
                            <SegmentedControl idPrefix={`live-size-${i}`} label="Group size" value={String(c.size)} options={["2", "3", "4"].map((v) => ({ value: v, label: `Groups of ${v}` }))} onChange={(v) => patch(i, { size: Number(v) })} />
                        )}
                        {c.mode === "preset" && (
                            <label className="block">
                                <span className="mb-1.5 block text-subhead font-bold text-label-2">Options, one per line</span>
                                <textarea value={c.options} onChange={(e) => patch(i, { options: e.target.value })} rows={4} className="w-full rounded-control bg-surface-2 p-3 text-body text-label outline-none focus:ring-2 focus:ring-accent" />
                            </label>
                        )}
                        {c.mode === "everyone" && <p className="text-footnote text-label-2">All members are candidates. Nobody sees themselves.</p>}
                    </div>
                </Card>
            ))}
            <Button fullWidth variant="secondary" icon={<Plus aria-hidden className="size-4" />} onClick={() => setCats((cs) => [...cs, blank()])}>Add a category</Button>
            <div className="space-y-2">
                <Button fullWidth loading={busy} onClick={() => void save(false)}>Save and schedule</Button>
                <Button fullWidth variant="secondary" loading={busy} onClick={() => void save(true)}>Save and go live now</Button>
                <p className="text-footnote text-label-2">Going live starts it early. Members then see it on Home. You still open each category yourself.</p>
            </div>
        </div>
    )
}

function Manage({ b, reload, onNew }: { b: NonNullable<LiveAdmin>; reload: () => void; onNew: () => void }) {
    const toast = useToast()
    const confirm = useConfirm()
    const [busy, setBusy] = useState(false)
    const run = async (fn: () => Promise<unknown>) => {
        setBusy(true)
        try {
            await fn()
        } catch (e) {
            toast.show((e as Error).message)
        } finally {
            setBusy(false)
            reload()
        }
    }
    const anyVoting = b.categories.some((c) => c.state === "voting")
    const nextId = b.status === "live" && !anyVoting ? b.categories.find((c) => c.state === "waiting")?.id : undefined
    return (
        <div className="space-y-4">
            <Card>
                <p className="text-footnote font-bold text-label-2">{b.name}</p>
                {b.status === "scheduled" && <p className="text-callout text-label-2">{b.start_mode === "ceremony" && b.starts_at ? `Scheduled. Goes live at ${formatCeremony(b.starts_at)}.` : "Scheduled. Waiting for you to go live."}</p>}
                {b.status === "live" && <p className="text-callout font-bold text-danger">Live now. Members can see it on Home.</p>}
                {b.status === "closed" && <p className="text-callout text-label-2">Closed.</p>}
            </Card>
            <ul className="space-y-2">
                {b.categories.map((c) => (
                    <li key={c.id}>
                        <Card>
                            <div className="flex items-center gap-3">
                                <div className="min-w-0 flex-1">
                                    <p className="text-callout font-bold">{c.name}</p>
                                    <p className="text-footnote text-label-2">
                                        {modeLabel(c)}
                                        {b.status !== "scheduled" ? ` · ${c.state === "voting" ? "Voting now" : c.state === "done" ? `Done${c.winners?.length ? `: ${c.winners.map((w) => w.name).join(" & ")}` : ""}` : "Waiting"}` : ""}
                                    </p>
                                </div>
                                {nextId === c.id && <Button size="sm" loading={busy} onClick={() => void run(() => liveOpenCategory(c.id))}>Open voting</Button>}
                                {c.state === "voting" && <Button size="sm" variant="secondary" loading={busy} onClick={() => void run(() => liveCloseCategory(c.id))}>Stop</Button>}
                            </div>
                        </Card>
                    </li>
                ))}
            </ul>
            {b.status !== "scheduled" && (
                <a href="/live" target="_blank" rel="noopener noreferrer" className={buttonClasses({ fullWidth: true })}>
                    Open the live screen
                </a>
            )}
            {b.status === "scheduled" && (
                <div className="space-y-2">
                    <Button fullWidth loading={busy} onClick={() => void run(() => liveGoLive(b.id))}>Go live now (start early)</Button>
                    <Button
                        fullWidth
                        variant="secondary"
                        onClick={async () => {
                            if (await confirm({ title: "Discard this live ballot?", message: "It hasn't started. You'll need to build it again.", confirmLabel: "Discard", destructive: true })) void run(() => liveDiscard(b.id))
                        }}
                    >
                        Discard
                    </Button>
                </div>
            )}
            {b.status === "live" && (
                <Button
                    fullWidth
                    variant="secondary"
                    disabled={anyVoting}
                    loading={busy}
                    onClick={async () => {
                        const left = b.categories.filter((c) => c.state === "waiting").length
                        if (left > 0 && !(await confirm({ title: "End the live ballot?", message: `${left} ${left === 1 ? "category was" : "categories were"} never opened.`, confirmLabel: "End it", destructive: true }))) return
                        void run(() => liveEnd(b.id))
                    }}
                >
                    {anyVoting ? "Stop the open category to end" : "End live ballot"}
                </Button>
            )}
            {b.status === "closed" && (
                <div className="space-y-2">
                    {b.published ? (
                        <p className="text-callout text-label-2">The winners are in Results and stats.</p>
                    ) : (
                        <>
                            <Button fullWidth loading={busy} disabled={!b.results_released} onClick={() => void run(() => livePublish(b.id))}>Add winners to results and stats</Button>
                            <p className="text-footnote text-label-2">{b.results_released ? "Adds each category you voted on to Results and everyone's stats. A tie records no winner." : "Release the results first (The envelope), then add the live winners."}</p>
                        </>
                    )}
                    <Button fullWidth variant="secondary" onClick={onNew}>Make another live ballot</Button>
                </div>
            )}
        </div>
    )
}

/** Committee: pre-make a live ballot, start it with the ceremony or early, run it one category at a time, end it. */
export default function LiveAdminPage() {
    const { data, error, reload } = usePoll(fetchLiveAdmin, 3000)
    const [making, setMaking] = useState(false)
    return (
        <Screen title="Live ballot" back={{ to: "/app/profile", label: "You" }} trailing={<a href="/live" target="_blank" rel="noopener noreferrer" className="min-h-11 px-3 py-3 text-callout font-bold text-accent">Live screen</a>}>
            {data === undefined && !error && <Skeleton shape="card" />}
            {data === undefined && error && <ErrorState title="Couldn't load the live ballot" body="Check your connection and try again." onRetry={reload} />}
            {data !== undefined &&
                (data === null || making ? (
                    <Builder onDone={() => { setMaking(false); reload() }} />
                ) : (
                    <Manage b={data} reload={reload} onNew={() => setMaking(true)} />
                ))}
        </Screen>
    )
}
