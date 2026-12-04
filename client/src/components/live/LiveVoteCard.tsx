import { useState } from "react"
import { Avatar } from "../../ui/Avatar"
import { Button } from "../../ui/Button"
import type { LiveNominee } from "./liveRound"

/** Phone voting: tap a candidate (or `groupSize` people for a group category), then lock it in. One vote, no changes.
 *  Photos stay hidden until the end. `nominees` already leaves out you and any group you're in. */
export function LiveVoteCard({ nominees, myVote, done, onVote, groupSize }: { nominees: LiveNominee[]; myVote: string | null; done: boolean; onVote: (id: string) => void; groupSize?: number }) {
    const [picked, setPicked] = useState<string[]>([])
    const locked = !!myVote || done
    const need = groupSize ?? 1
    const chosen = myVote ? myVote.split("|") : picked
    const toggle = (id: string) => setPicked((p) => (need === 1 ? [id] : p.includes(id) ? p.filter((x) => x !== id) : p.length < need ? [...p, id] : p))
    const label = picked.map((id) => nominees.find((n) => n.id === id)?.name).join(" + ")
    return (
        <div className="space-y-3">
            {groupSize && !locked && <p className="text-callout text-label-2">Pick exactly {groupSize} people.</p>}
            <ul className="grid grid-cols-2 gap-2">
                {nominees.map((n) => (
                    <li key={n.id}>
                        <button
                            type="button"
                            disabled={locked}
                            aria-pressed={chosen.includes(n.id)}
                            onClick={() => toggle(n.id)}
                            className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-control p-2 text-left text-subhead font-bold disabled:cursor-default ${chosen.includes(n.id) ? "bg-accent text-on-accent" : "bg-surface"} ${locked && !chosen.includes(n.id) ? "opacity-60" : ""}`}
                        >
                            <Avatar id={n.id} name={n.name} src={done ? n.photo : null} size={32} decorative />
                            <span className="truncate">{n.name}</span>
                        </button>
                    </li>
                ))}
            </ul>
            {!locked && (
                <Button fullWidth disabled={picked.length !== need} onClick={() => onVote([...picked].sort().join("|"))}>
                    {picked.length === need ? `Lock in ${label}` : need === 1 ? "Pick someone" : `Pick ${need - picked.length} more`}
                </Button>
            )}
            <p aria-live="polite" className="text-center text-callout text-label-2">
                {done ? "Voting is closed." : myVote ? "Vote locked in." : "One vote each. No changes."}
            </p>
        </div>
    )
}
