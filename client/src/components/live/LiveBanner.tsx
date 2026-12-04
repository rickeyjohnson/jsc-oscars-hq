import { Radio } from "lucide-react"
import { Card } from "../../ui/Card"

/** Shows on Home (and the ballot list) while a ballot is being voted on live. */
export function LiveBanner({ ballot, category, voted, members, youVoted, onOpen }: { ballot: string; category: string; voted: number; members: number; youVoted: boolean; onOpen: () => void }) {
    return (
        <Card>
            <button type="button" onClick={onOpen} className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-left">
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-danger text-on-inverse"><Radio className="size-5" /></span>
                <span className="min-w-0 flex-1">
                    <span className="block text-footnote font-bold text-danger">Live voting now</span>
                    <span className="block truncate text-headline">{category}</span>
                    <span className="block truncate text-footnote text-label-2">{ballot} · {voted} of {members} voted</span>
                </span>
                <span className="rounded-control bg-accent px-3 py-2 text-callout font-bold text-on-accent">{youVoted ? "Watch" : "Vote"}</span>
            </button>
        </Card>
    )
}
