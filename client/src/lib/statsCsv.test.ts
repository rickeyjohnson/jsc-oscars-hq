import { describe, expect, it } from "vitest"
import { buildStatsCsv, statsCsvFileName } from "./statsCsv"
import type { Nominee, ResultRow } from "../types"

const nom = (id: string, display_name: string, member_ids: string[] = []): Nominee => ({ id, display_name, type: "member", member_ids })
const row = (category_id: string, winner: string | null, ids: string[]): ResultRow => ({ category_id, decided_ballot_id: "b", winner_nominee_id: winner, nominee_ids: ids, top3_nominee_ids: ids, decided_by: null })

describe("buildStatsCsv", () => {
    const nominees = { a: nom("a", "Rickey", ["m1"]), b: nom("b", "Kadin", ["m2"]), x: nom("x", "orange banana") }
    const results = [row("c1", "a", ["a", "b", "x"]), row("c2", "a", ["a", "b"]), row("c3", "b", ["a", "b"])]
    it("lists members only: name, wins, noms and win %, most wins first", () => {
        const csv = buildStatsCsv(results, nominees, [{ id: "m1", name: "Rickey" }, { id: "m2", name: "Kadin" }])
        expect(csv).toBe("Name,Wins,Noms,Win %\nRickey,2,3,66.7\nKadin,1,3,33.3\n")
    })
    it("header only when nothing is decided", () => expect(buildStatsCsv([], nominees, [])).toBe("Name,Wins,Noms,Win %\n"))
    it("names the file after the ballot", () => expect(statsCsvFileName("Fall: 2026")).toBe("Fall- 2026 stats.csv"))
})
