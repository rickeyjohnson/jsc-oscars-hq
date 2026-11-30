import { useCallback, useEffect, useMemo, useState } from "react"
import { Check, Plus } from "lucide-react"
import { useUserData } from "../context/UserContenxt"
import { addAward, fetchAwards, type TrophyAward } from "../api/trophies"
import { failureMessage } from "../lib/failure"
import { AWARD_CATALOG, CATALOG_SEMESTERS, OPEN_AWARDS } from "../lib/labs/awardCatalog"
import { fieldCls } from "../components/committee/ActionSheet"
import { Button } from "../ui/Button"
import { Screen } from "../ui/Screen"
import { TextField } from "../ui/TextField"
import { useToast } from "../ui/Toast"

/** Settings > Claim an award: put an award you won on your trophy shelf. Pick it from the slides or type your own. Stats don't change. */
export default function ClaimAwardPage() {
    const { member } = useUserData()
    const toast = useToast()
    const [semester, setSemester] = useState(CATALOG_SEMESTERS[0])
    const [mine, setMine] = useState<TrophyAward[]>([])
    const [busy, setBusy] = useState<string | null>(null)
    const [typed, setTyped] = useState("")
    const [error, setError] = useState<string | null>(null)

    const load = useCallback(() => {
        fetchAwards().then(setMine).catch((e) => console.error(e))
    }, [])
    useEffect(load, [load])

    const held = useMemo(() => new Set(mine.filter((a) => a.member_id === member?.id && a.semester === semester).map((a) => a.award.toLowerCase())), [mine, member, semester])
    const open = new Set((OPEN_AWARDS[semester] ?? []).map((a) => a.toLowerCase()))
    // Awards nobody has named yet come first, then the rest of the semester.
    const awards = [...(AWARD_CATALOG[semester] ?? [])].sort((a, b) => Number(open.has(b.toLowerCase())) - Number(open.has(a.toLowerCase())))

    const claim = async (award: string) => {
        if (!member || !award.trim()) return
        setBusy(award)
        setError(null)
        try {
            await addAward(member.id, semester, award)
            toast.show("Claimed. Waiting for the committee")
            setTyped("")
            load()
        } catch (e) {
            console.error(e)
            setError(failureMessage("add this award", e))
        } finally {
            setBusy(null)
        }
    }

    return (
        <Screen title="Claim an award" back={{ to: "/app/profile/settings", label: "Settings" }}>
            <div className="mx-auto max-w-xl space-y-4">
                <p className="text-callout text-label-2">Won something? Add it to your trophy shelf. It shows on your shelf as pending until the committee approves it. Your stats don't change.</p>
                <div>
                    <label htmlFor="claim-sem" className="mb-1.5 block text-subhead font-bold text-label-2">
                        Semester
                    </label>
                    <select id="claim-sem" value={semester} onChange={(e) => setSemester(e.target.value)} className={fieldCls}>
                        {CATALOG_SEMESTERS.map((s) => (
                            <option key={s} value={s}>
                                {s}
                            </option>
                        ))}
                    </select>
                </div>
                {error && <p role="alert" className="text-subhead text-danger">{error}</p>}
                <ul className="list-none divide-y divide-sep overflow-hidden rounded-card bg-surface p-0">
                    {awards.map((a) => {
                        const have = held.has(a.toLowerCase())
                        return (
                            <li key={a} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
                                <span className="min-w-0">
                                    <span className="block break-words text-callout">{a}</span>
                                    {open.has(a.toLowerCase()) && <span className="block text-footnote text-label-2">Winner unknown, claim it if it's yours</span>}
                                </span>
                                {have ? (
                                    <span className="inline-flex shrink-0 items-center gap-1 text-subhead text-label-2">
                                        <Check aria-hidden className="size-4" /> Claimed
                                    </span>
                                ) : (
                                    <Button variant="secondary" size="sm" loading={busy === a} onClick={() => void claim(a)}>
                                        Claim
                                    </Button>
                                )}
                            </li>
                        )
                    })}
                </ul>
                <div className="space-y-2 rounded-card bg-surface p-4">
                    <h3 className="text-headline">Not listed? Type it</h3>
                    <TextField label="Award" value={typed} maxLength={80} placeholder="Best Dressed" onChange={(e) => setTyped(e.target.value)} />
                    <p className="text-footnote text-label-2">Goes in {semester}. For a group award, add who it was with, like "Best Duo (with Sam)".</p>
                    <Button icon={<Plus aria-hidden className="size-4" />} disabled={!typed.trim()} loading={busy === typed} onClick={() => void claim(typed)}>
                        Add to my shelf
                    </Button>
                </div>
            </div>
        </Screen>
    )
}
