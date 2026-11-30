import { Settings, Shapes, Sparkles, Trophy, Stamp, LineChart, Laugh } from "lucide-react"
import { Game } from "../pages/assembly/ShapeSorter"
import { GroupedSection } from "../ui/GroupedSection"
import { ListRow } from "../ui/ListRow"
import { Sidebar } from "../ui/Sidebar"
import { TabBar } from "../ui/TabBar"

const icon = (I: typeof Settings) => <I aria-hidden className="size-5 text-label-2" />

function YouPage() {
    return (
        <div className="space-y-6">
            <p className="text-title-2 font-bold">You</p>
            <GroupedSection header="Account">
                <ListRow title="Settings" leading={icon(Settings)} chevron to="#" />
            </GroupedSection>
            <GroupedSection header="The Assembly">
                <ListRow title="Shape sorter" subtitle="Fit the blocks into the holes" leading={icon(Shapes)} chevron to="/dev/shapes" />
            </GroupedSection>
            <GroupedSection header="Your seasons">
                <ListRow title="Wrapped" subtitle="Your recap of any past season" leading={icon(Sparkles)} chevron to="#" />
                <ListRow title="Trophy shelf" leading={icon(Trophy)} chevron to="#" />
                <ListRow title="Voting stickers" leading={icon(Stamp)} chevron to="#" />
            </GroupedSection>
            <GroupedSection header="Labs">
                <ListRow title="Joke generator" leading={icon(Laugh)} chevron to="#" />
                <ListRow title="Markets" leading={icon(LineChart)} chevron to="#" />
            </GroupedSection>
        </div>
    )
}

/** Dev-only: the shape sorter without sign-in, desktop and phone width side by side. Route /dev/shapes. */
export default function ShapesMock() {
    return (
        <div className="min-h-dvh space-y-8 bg-bg p-6 text-label">
            <p className="text-title-2 font-bold">Shape sorter mock (dev only)</p>
            <div>
                <p className="mb-2 text-footnote text-label-2">Where it sits: desktop sidebar (Dakarai or Anthony signed in: Assembly only, no committee) and the You page on the app</p>
                <div className="grid gap-6 lg:grid-cols-[260px_1fr_390px]">
                    <div className="relative h-[780px] overflow-hidden rounded-card border border-sep" style={{ transform: "translateZ(0)" }}>
                        <Sidebar active={null} committee={false} assembly user={{ id: "me", name: "Dakarai" }} onLogout={() => {}} />
                    </div>
                    <div className="hidden lg:block" />
                    <div className="mx-auto w-[390px] max-w-full overflow-hidden rounded-[2.5rem] border-4 border-sep bg-bg" style={{ transform: "translateZ(0)" }}>
                        <div className="h-[640px] overflow-y-auto px-4 pb-4 pt-10">
                            <YouPage />
                        </div>
                        <TabBar active="you" />
                    </div>
                </div>
            </div>
            <div className="grid gap-8 lg:grid-cols-[1fr_390px]">
                <div className="rounded-card border border-sep bg-bg p-6">
                    <p className="mb-3 text-footnote text-label-2">Desktop</p>
                    <Game />
                </div>
                <div>
                    <p className="mb-2 text-footnote text-label-2">App</p>
                    <div className="mx-auto w-[390px] max-w-full overflow-hidden rounded-[2.5rem] border-4 border-sep bg-bg px-4 pb-8 pt-10" style={{ transform: "translateZ(0)" }}>
                        <Game />
                    </div>
                </div>
            </div>
        </div>
    )
}
