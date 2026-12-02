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
    return (
        <div className="space-y-8">
            {sections.map((s, n) => (
                <section key={`${s.name}-${n}`} aria-label={titled ? s.name : undefined} className="space-y-3">
                    {titled && s.name && <h3 className="font-display text-title-2">{s.name}</h3>}
                    <div className="grid grid-cols-1 gap-4 min-[1024px]:grid-cols-2">
                        {s.cards.map(({ card, index }) => (
                            <RevealCard key={card.category_id} card={card} index={index} avatars={avatars} />
                        ))}
                    </div>
                </section>
            ))}
        </div>
    )
}
