import { useCallback, useEffect, useRef, useState } from "react"
import { fetchPastStats } from "../../api/pastStats"
import { fetchMembers } from "../../api/members"
import { fetchCurrentSeason, fetchSeasons } from "../../api/ballots"
import { fetchSeasonResults } from "../../api/results"
import { nomineeStats, statsResults, winNames } from "../../lib/stats"
import { buildModel, semesterLabel, type StatsModel } from "../../lib/statsLab"
import type { Nominee, Season } from "../../types"

export type StatsLoad =
    | { state: "loading" }
    | { state: "error" }
    | { state: "unavailable" }
    /** pendingLabel: the live season is not released yet (its numbers are hidden); releasedLabel: it is in the model as the last column. */
    | { state: "ready"; model: StatsModel; pendingLabel: string | null; releasedLabel: string | null; empty: boolean }

/**
 * Everything the stats screens need: past semesters (public), the member list and, only once the live season's results are
 * released, that season as the last column. Before release nothing about the live season is requested besides the season row.
 */
export function useStatsData(enabled = true): { load: StatsLoad; reload: () => void } {
    const [load, setLoad] = useState<StatsLoad>({ state: "loading" })
    const seq = useRef(0)
    const run = useCallback(async () => {
        if (!enabled) return
        const mine = ++seq.current
        setLoad({ state: "loading" })
        try {
            const [past, members, season, seasons] = await Promise.all([fetchPastStats(), fetchMembers(), fetchCurrentSeason().catch(() => null), fetchSeasons().catch(() => [] as Season[])])
            if (mine !== seq.current) return
            if (!past.available) {
                setLoad({ state: "unavailable" })
                return
            }
            const inPast = new Set(past.rows.map((r) => r.season_label))
            const tally = async (s: Season) => {
                const { categories, results } = await fetchSeasonResults(s.id)
                const nominees: Record<string, Nominee> = {}
                for (const c of categories) for (const n of c.nominees) nominees[n.id] = n
                const counted = statsResults(Object.values(results), categories)
                const nameById = new Map(members.map((m) => [m.id, m.name]))
                return { label: semesterLabel(s.name), tallies: nomineeStats(counted, nominees).members, names: winNames(counted, categories, nominees, (id) => nameById.get(id) ?? "Someone") }
            }
            const earlier = await Promise.all(seasons.filter((s) => s.id !== season?.id && s.results_released_at != null && !inPast.has(semesterLabel(s.name))).reverse().map(tally))
            let current: Awaited<ReturnType<typeof tally>> | null = null
            if (season && season.results_released_at != null && !inPast.has(semesterLabel(season.name))) current = await tally(season)
            if (mine !== seq.current) return
            const model = buildModel({ rows: past.rows, members, current, earlier })
            setLoad({
                state: "ready",
                model,
                pendingLabel: season && !current ? semesterLabel(season.name) : null,
                releasedLabel: current?.label ?? null,
                empty: model.sems.length === 0,
            })
        } catch (e) {
            if (mine !== seq.current) return
            console.error("Error loading stats: ", e)
            setLoad({ state: "error" })
        }
    }, [enabled])
    useEffect(() => {
        void run()
    }, [run])
    return { load, reload: () => void run() }
}
