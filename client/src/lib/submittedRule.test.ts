import { describe, expect, it } from "vitest"
import type { Ballot, Member } from "../types"
import { ballotCardStatus, ballotDone, completionByMember, openBallotRows, pendingBallots, type BallotSummary } from "./voting"
import { isFinished, orderVoters, votedSummary } from "./ballotFlow"

const now = new Date("2026-12-02T12:00:00Z")
const ballot = (over: Partial<BallotSummary> = {}): BallotSummary => ({
    id: "b1", season_id: "s", parent_ballot_id: null, name: "Main", round: "main", status: "open",
    opens_at: "2026-12-01T00:00:00Z", closes_at: "2026-12-03T00:00:00Z", category_count: 10, my_vote_count: 6, ...over,
})

describe("submitting a ballot finishes it, even with categories skipped", () => {
    it("a submitted ballot reads as voted on the card", () => {
        expect(ballotCardStatus(ballot() as Ballot, 10, 6, now)).toBe("open")
        expect(ballotCardStatus(ballot({ submitted: true }), 10, 6, now)).toBe("voted")
    })
    it("a submitted ballot with no votes at all still counts as done", () => {
        expect(ballotDone(ballot({ submitted: true, my_vote_count: 0 }))).toBe(true)
        expect(ballotDone(ballot({ my_vote_count: 10 }))).toBe(true)
        expect(ballotDone(ballot())).toBe(false)
    })
    it("is not pending and sorts as full once submitted", () => {
        const done = ballot({ id: "d", submitted: true })
        const todo = ballot({ id: "t" })
        expect(pendingBallots([done, todo], now).map((b) => b.id)).toEqual(["t"])
        expect(openBallotRows([done, todo], now).map((b) => b.id)).toEqual(["t", "d"])
    })
    it("committee view: a member who submitted is finished with votes missing", () => {
        const members: Member[] = [
            { id: "1", name: "Demich", user_id: "u1" },
            { id: "2", name: "Sam", user_id: "u2" },
        ]
        const votes = [{ voter_id: "u1", category_id: "c1" }]
        const rows = completionByMember(members, votes, 10, new Set(["u1"]))
        const demich = rows.find((r) => r.name === "Demich")!
        expect(isFinished(demich)).toBe(true)
        expect(isFinished(rows.find((r) => r.name === "Sam")!)).toBe(false)
        const s = votedSummary(rows)
        expect(s.finished).toBe(1)
        expect(s.partial).toBe(0)
        expect(s.none).toBe(1)
        expect(orderVoters(rows)[0].name).toBe("Sam")
    })
    it("someone who submitted with zero votes is finished, not 'not started'", () => {
        const rows = completionByMember([{ id: "1", name: "A", user_id: "u1" }], [], 5, new Set(["u1"]))
        const s = votedSummary(rows)
        expect(s).toMatchObject({ finished: 1, none: 0, partial: 0, left: 0 })
    })
})
