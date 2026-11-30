import { useState } from "react"
import { Copy, Plus } from "lucide-react"
import { Button } from "../../ui/Button"
import OscarLogo from "../../components/OscarLogo"
import { Card } from "../../ui/Card"
import { Bubble, ShelfBoard } from "../../pages/labs/TrophyShelf"
import { chunk, PER_SHELF, type Trophy as TrophyItem } from "../../lib/labs/shelf"

const STICKERS = ["vote-star", "i-voted-court", "ballot-box", "your-vote-matters", "vote-your-voice", "vote-bang", "i-voted-twice"]
const src = (n: string) => `/stickers/${n}.png`

const ballots = [
    { name: "JSC Oscars Fall 2026 Ballot", at: "Dec 1, 8:42 PM", sticker: STICKERS[0] },
    { name: "Fall 2026 Tiebreaker", at: "Dec 3, 6:15 PM", sticker: STICKERS[6] },
    { name: "Fall 2025 Ballot", at: "Dec 1, 12:57 AM", sticker: STICKERS[3] },
    { name: "Fall 2025 Tiebreaker", at: null, sticker: STICKERS[5] },
]

const MINE: [string, string[]][] = [
    ["Spring 26", ["Best Room", "Coldest Takes", "Worst D&D Player", "Israel's Second Strongest Soldier"]],
    ["Fall 25", ["Mr. Clean", "Most Likely to Get Murdered", "The People's Committee (JSC HQ)"]],
    ["Spring 25", ["AITA Award", "Contrarian Award", "Y'all Talking About DEI?", "Mr. JSC"]],
    ["Fall 24", ["Hawk Tuah", "Colonizer", "Craziest Comment", "Unfunny Guy", "1st Team All-Goon"]],
    ["Spring 24", ["The Instigator", "Fraudwatch", "Tony Hawk", "Best Spades Duo"]],
    ["Fall 23", ["Best Duo", "Best Trio", "The Keeper of the Gate", "Best Sidechatter"]],
]
const TROPHIES: TrophyItem[] = MINE.flatMap(([semester, names]) => names.map((award, i) => ({ key: `${semester}-${i}`, semester, award, awardId: `${semester}-${i}` })))

function RickeyShelf() {
    const [active, setActive] = useState<string | null>("Spring 26-1")
    return (
        <div className="space-y-3">
            <p className="text-callout text-label-2">Only you can see this shelf. Tap a trophy to see its award.</p>
            <ShelfBoard
                shelves={chunk(TROPHIES, PER_SHELF)}
                active={active}
                onToggle={(k) => setActive(active === k ? null : k)}
                renderBubble={(t) => (
                    <Bubble>
                        <p className="text-footnote font-bold leading-tight">{t.award}</p>
                        <p className="text-caption-2 opacity-80">{t.semester}</p>
                    </Bubble>
                )}
            />
            <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="md" icon={<Plus aria-hidden className="size-4" />}>
                    Add an award
                </Button>
                <Button variant="secondary" size="md" icon={<Copy aria-hidden className="size-4" />}>
                    Copy my awards
                </Button>
            </div>
        </div>
    )
}

function Placement({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="min-w-0">
            <p className="mb-2 text-footnote text-label-2">{title}</p>
            {children}
        </div>
    )
}

export default function WinsStickers() {
    return (
        <div className="space-y-8">
            <div className="grid gap-6 md:grid-cols-2">
                <Placement title="Labs trophy shelf: every trophy named from the slides (participation awards added)">
                    <div className="space-y-3">
                        <RickeyShelf />
                    </div>
                </Placement>

                <div className="space-y-6">
                    <Placement title="Labs: Voting stickers (main ballots and tiebreakers you submitted, with the date and time)">
                        <Card>
                            <div className="grid grid-cols-2 gap-4">
                                {ballots.map((b) => (
                                    <div key={b.name} className="text-center">
                                        <img src={src(b.sticker)} alt="" width={96} height={96} className={`mx-auto size-24 ${b.at ? "" : "opacity-25 grayscale"}`} />
                                        <p className="mt-2 text-callout font-bold leading-tight">{b.name}</p>
                                        <p className="text-footnote text-label-2">{b.at ?? "Not voted yet"}</p>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    </Placement>

                    <Placement title="Top logo: random sticker, bottom right, tilted left 8 degrees, covering the bottom half of the S. Only after you submit an open ballot; gone when the next ballot opens or the season ends.">
                        <div className="grid grid-cols-2 gap-3">
                            <Card className="grid place-items-center py-6">
                                <p className="mb-3 text-footnote text-label-2">Voted</p>
                                <div className="relative">
                                    <OscarLogo size="xxsmall" decorative />
                                    <img src={src("your-vote-matters")} alt="" className="pointer-events-none absolute -bottom-2.5 -right-3 size-7 -rotate-[8deg]" />
                                </div>
                            </Card>
                            <Card className="grid place-items-center py-6">
                                <p className="mb-3 text-footnote text-label-2">Not voted, or next ballot opened</p>
                                <OscarLogo size="xxsmall" decorative />
                            </Card>
                        </div>
                    </Placement>
                </div>
            </div>
        </div>
    )
}
