import { useState } from "react"
import { Download } from "lucide-react"
import { Button } from "../../ui/Button"
import { fetchBallotDetail } from "../../api/ballots"
import { fetchMembers } from "../../api/members"
import { fetchResults } from "../../api/results"
import { buildStatsCsv, statsCsvFileName } from "../../lib/statsCsv"
import type { Nominee } from "../../types"

type Props = { ballotId: string; ballotName: string }

// Wins, noms and win % for one ballot, built in the browser from its recorded results.
const ExportStatsCsvButton = ({ ballotId, ballotName }: Props) => {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const run = async () => {
        setBusy(true)
        setError(null)
        try {
            const [detail, members] = await Promise.all([fetchBallotDetail(ballotId), fetchMembers()])
            const results = await fetchResults(detail.categories.map((c) => c.id))
            const nominees: Record<string, Nominee> = {}
            for (const c of detail.categories) for (const n of c.nominees) nominees[n.id] = n
            const csv = buildStatsCsv(results, nominees, members)
            const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
            const a = document.createElement("a")
            a.href = url
            a.download = statsCsvFileName(ballotName)
            document.body.appendChild(a)
            a.click()
            a.remove()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
        } catch (e) {
            console.error(e)
            setError("Couldn't export the stats. Check your connection and try again.")
        } finally {
            setBusy(false)
        }
    }

    return (
        <div className="flex flex-col items-end gap-1">
            <Button variant="secondary" size="sm" onClick={run} loading={busy} loadingLabel="Exporting…" icon={<Download aria-hidden className="size-4" />}>
                Stats CSV
            </Button>
            {error && <span role="alert" className="text-footnote font-bold">{error}</span>}
        </div>
    )
}

export default ExportStatsCsvButton
