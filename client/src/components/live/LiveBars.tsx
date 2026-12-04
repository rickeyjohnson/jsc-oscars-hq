import { Avatar } from "../../ui/Avatar"
import { avatarFallback } from "../../ui/logic/avatar"
import { PEBBLE_CLASS } from "../../ui/logic/pebble"
import { barPercent, leaders, tally, type LiveNominee, type LiveVote } from "./liveRound"

/** Live vote bars. Each candidate keeps their pebble color; photos stay hidden (initials) until the round is over.
 *  "columns" is the big screen, "rows" is the phone. */
export function LiveBars({ nominees, votes, done, layout, height = 400, showPhotos = false }: { nominees: LiveNominee[]; votes: LiveVote[]; done: boolean; layout: "columns" | "rows"; height?: number; /** Show photos before the round ends (the committee screen). Phones keep them hidden. */ showPhotos?: boolean }) {
    const t = tally(nominees, votes)
    const top = Math.max(0, ...Object.values(t))
    const win = done ? new Set(leaders(nominees, votes).map((n) => n.id)) : new Set<string>()
    const face = (n: LiveNominee, size: 32 | 40) => <Avatar id={n.id} name={n.name} src={done || showPhotos ? n.photo : null} size={size} decorative />
    const bar = (n: LiveNominee) => {
        const peb = PEBBLE_CLASS[avatarFallback(n.id)]
        return `${peb.bg} ${done && !win.has(n.id) ? "opacity-40" : ""} ${win.has(n.id) ? "ring-2 ring-label" : ""}`
    }
    if (layout === "rows") {
        return (
            <ul aria-label="Live vote counts" className="space-y-2">
                {nominees.map((n) => (
                    <li key={n.id} className="flex items-center gap-2">
                        {face(n, 32)}
                        <span className="w-20 shrink-0 truncate text-footnote font-bold">{n.name}</span>
                        <div className="h-5 flex-1 rounded-full bg-surface">
                            <div aria-label={`${n.name}: ${t[n.id]} votes`} className={`h-full rounded-full transition-[width] duration-500 ease-out ${bar(n)}`} style={{ width: `${barPercent(t[n.id], top)}%` }} />
                        </div>
                        <span className="w-5 text-right text-callout font-bold tabular-nums">{t[n.id]}</span>
                    </li>
                ))}
            </ul>
        )
    }
    return (
        <ul aria-label="Live vote counts" className="flex items-end justify-between gap-1.5" style={{ height }}>
            {nominees.map((n) => (
                <li key={n.id} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5" style={{ height: "100%" }}>
                    <span className="text-callout font-bold tabular-nums">{t[n.id]}</span>
                    <div className="flex w-full flex-1 items-end">
                        <div aria-label={`${n.name}: ${t[n.id]} votes`} className={`w-full rounded-t-control transition-[height] duration-500 ease-out ${bar(n)}`} style={{ height: `${barPercent(t[n.id], top)}%` }} />
                    </div>
                    {face(n, height > 500 ? 40 : 32)}
                    <span className={`w-full truncate text-center font-bold ${height > 500 ? "text-subhead" : "text-caption-1"}`}>{n.name}</span>
                </li>
            ))}
        </ul>
    )
}
