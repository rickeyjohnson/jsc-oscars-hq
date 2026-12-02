import { useState, type ReactNode } from "react"
import { ChevronDown } from "lucide-react"
import { RevealCard } from "../../ui/RevealCard"
import { EmptyState } from "../../ui/EmptyState"
import { Trophy } from "lucide-react"
import type { ResultCard } from "../../lib/resultsView"

export function WinnersView({ cards, avatars }: { cards: ResultCard[]; avatars: Record<string, string | null> }) {
    if (cards.length === 0) return <EmptyState icon={Trophy} title="No categories yet" />
    // One section per ballot (in ballot order). A single ballot keeps the plain grid.
    const sections: { name: string | undefined; cards: { card: ResultCard; index: number }[] }[] = []
    cards.forEach((card, index) => {
        const last = sections[sections.length - 1]
        if (last && last.name === card.ballot) last.cards.push({ card, index })
        else sections.push({ name: card.ballot, cards: [{ card, index }] })
    })
    const titled = sections.length > 1
    const grid = (list: { card: ResultCard; index: number }[]) => (
        <div className="grid grid-cols-1 gap-4 min-[1024px]:grid-cols-2">
            {list.map(({ card, index }) => (
                <RevealCard key={card.category_id} card={card} index={index} avatars={avatars} />
            ))}
        </div>
    )
    if (!titled) return grid(sections[0].cards)
    return (
        <div className="space-y-3">
            {sections.map((s, n) => (
                <BallotSection key={`${s.name}-${n}`} name={s.name ?? "Ballot"} count={s.cards.length} startOpen={n === 0}>
                    {grid(s.cards)}
                </BallotSection>
            ))}
        </div>
    )
}

function BallotSection({ name, count, startOpen, children }: { name: string; count: number; startOpen: boolean; children: ReactNode }) {
    const [open, setOpen] = useState(startOpen)
    return (
        <section className="overflow-hidden rounded-card bg-surface-2">
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-4 py-2 text-left">
                <span className="min-w-0">
                    <span className="block font-display text-title-2">{name}</span>
                    <span className="block text-footnote text-label-2">{count} {count === 1 ? "category" : "categories"}</span>
                </span>
                <ChevronDown aria-hidden className={`size-5 shrink-0 text-label-2 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open && <div className="p-4 pt-1">{children}</div>}
        </section>
    )
}
