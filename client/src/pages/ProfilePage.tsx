import { Flair } from "../ui/Flair"
import { ringClass, useCosmetic } from "../lib/shop/cosmetics"
import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { Award, Calendar, LineChart, Shapes, ShoppingBag, Ticket, CircleDot, KeyRound, Laugh, LogOut, Stamp, Trophy, Dices, ArrowUpDown, Pencil, Plus, Sparkles, Radio, Settings, SquareCheckBig, Users } from "lucide-react"
import { supabase } from "../supabaseClient"
import { isAssembly } from "../lib/assembly"
import { useUserData } from "../context/UserContenxt"
import { displayName } from "../lib/displayName"
import { SeasonSheet } from "../components/committee/SeasonSheet"
import JokeGeneratorModal from "../components/JokeGeneratorModal"
import EditProfileModal from "../components/EditProfileModal"
import { Avatar } from "../ui/Avatar"
import { GroupedSection } from "../ui/GroupedSection"
import { ListRow } from "../ui/ListRow"
import { Screen } from "../ui/Screen"
import { Button } from "../ui/Button"
import { MyStats } from "./stats/MyStats"
import { clearAll } from "../lib/cache/clear"

const icon = (I: typeof Settings) => <I aria-hidden className="size-5 text-label-2" />

const ProfilePage = () => {
    const { profile, member } = useUserData()
    const isCommittee = Boolean(profile?.is_committee)
    const navigate = useNavigate()
    const [manageOpen, setManageOpen] = useState(false)
    const [jokeOpen, setJokeOpen] = useState(false)
    const [editOpen, setEditOpen] = useState(false)

    const name = displayName(member, profile)
    const myCos = useCosmetic({ memberId: member?.id, name })
    return (
        <Screen title="You" width="wide">
            <div className="flex items-center gap-4 pb-6">
                <Avatar id={member?.id ?? profile?.user_id ?? name} name={name || "You"} src={profile?.image_url} size={96} ring="pebble" cosmeticRing={ringClass(myCos?.ring)} />
                <div className="min-w-0 flex-1">
                    <h2 className="truncate text-title-1">{name}<Flair memberId={member?.id} name={name} /></h2>
                    {profile?.email && <p className="truncate text-subhead text-label-2">{profile.email}</p>}
                    <div className="mt-2">
                        <Button variant="secondary" size="sm" icon={<Pencil aria-hidden className="size-4" />} onClick={() => setEditOpen(true)}>Edit profile</Button>
                    </div>
                </div>
            </div>
            <MyStats />
            <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
                <div className="space-y-6">
                    <GroupedSection header="Account">
                        <ListRow title="Settings" leading={icon(Settings)} chevron to="/app/profile/settings" />
                    </GroupedSection>
                    {isAssembly(member?.name) && (
                        <GroupedSection header="The Assembly">
                            <ListRow title="Shape sorter" subtitle="Fit the blocks into the holes" leading={icon(Shapes)} chevron to="/app/profile/labs/shapes" />
                        </GroupedSection>
                    )}
                    {isCommittee && (
                        <GroupedSection header="Committee">
                            <ListRow title="New ballot" leading={icon(Plus)} chevron to="/app/profile/ballots/create" />
                            <ListRow title="Manage ballots" leading={icon(SquareCheckBig)} chevron to="/app/profile/ballots" />
                            <ListRow title="Live ballot" subtitle="Pre-make it, start it, run it at the ceremony" leading={icon(Radio)} chevron to="/app/profile/live" />
                            <ListRow title="Award claims" subtitle="Approve awards members claim" leading={icon(Award)} chevron to="/app/profile/award-claims" />
                            <ListRow title="Shop requests" subtitle="Approve polls, footnotes and awards" leading={icon(ShoppingBag)} chevron to="/app/profile/shop-requests" />
                            <ListRow title="Members" leading={icon(Users)} chevron to="/app/profile/members" />
                            <ListRow title="The envelope" leading={icon(KeyRound)} chevron to="/app/profile/release" />
                            <ListRow title="Season and ceremony date" leading={icon(Calendar)} chevron onClick={() => setManageOpen(true)} />
                        </GroupedSection>
                    )}
                </div>
                <div className="space-y-6">
                    <GroupedSection header="Your seasons">
                        <ListRow title="Wrapped" subtitle="Your recap of any past season" leading={icon(Sparkles)} chevron to="/app/profile/wrapped" />
                        <ListRow title="Trophy shelf" subtitle="Your wins on display. Only you see it." leading={icon(Trophy)} chevron to="/app/profile/labs/trophies" />
                        <ListRow title="Voting stickers" subtitle="One for every ballot you submit" leading={icon(Stamp)} chevron to="/app/profile/labs/stickers" />
                    </GroupedSection>
                    <GroupedSection header="Labs">
                        <ListRow title="Joke generator" leading={icon(Laugh)} chevron onClick={() => setJokeOpen(true)} />
                        <ListRow title="Shop" subtitle="Spend your credits" leading={icon(ShoppingBag)} chevron to="/app/profile/labs/shop" />
                        <ListRow title="Tickets" subtitle="Your acceptance speech tickets" leading={icon(Ticket)} chevron to="/app/profile/labs/tickets" />
                        <ListRow title="Markets" subtitle="Predict the winners with play credits" leading={icon(LineChart)} chevron to="/app/profile/labs/markets" />
                        {!isAssembly(member?.name) && <ListRow title="Shape sorter" subtitle="Fit the blocks into the holes" leading={icon(Shapes)} chevron to="/app/profile/labs/shapes" />}
                        <ListRow title="Balls" subtitle="Toss everyone around" leading={icon(CircleDot)} chevron to="/app/profile/labs/balls" />
                        <ListRow title="Higher or lower" subtitle="Who has more? Keep your streak" leading={icon(ArrowUpDown)} chevron to="/app/profile/labs/higher-lower" />
                        <ListRow title="Slot machine" subtitle="Match three faces" leading={icon(Dices)} chevron to="/app/profile/labs/slots" />
                    </GroupedSection>
                    <GroupedSection>
                        <ListRow
                            title="Log out"
                            destructive
                            leading={<LogOut aria-hidden className="size-5 text-danger" />}
                            onClick={async () => {
                                clearAll()
                                await supabase.auth.signOut()
                                navigate("/", { replace: true })
                            }}
                        />
                    </GroupedSection>
                </div>
            </div>
            <SeasonSheet open={manageOpen} onClose={() => setManageOpen(false)} />
            <JokeGeneratorModal isOpen={jokeOpen} onClose={() => setJokeOpen(false)} />
            <EditProfileModal isOpen={editOpen} onClose={() => setEditOpen(false)} />
        </Screen>
    )
}

export default ProfilePage
