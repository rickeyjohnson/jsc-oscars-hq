import { describe, expect, it } from "vitest"
import { tradeAccess } from "./access"

const base = { now: new Date("2026-12-02T12:00:00Z"), ceremonyAt: "2026-12-04T20:00:00Z", releasedAt: null, submitted: true, isCommittee: false, mainBallotOpen: true }

describe("tradeAccess", () => {
    it("open for a member who submitted", () => expect(tradeAccess(base)).toBe("open"))
    it("needs a submitted ballot first", () => expect(tradeAccess({ ...base, submitted: false })).toBe("needs_submit"))
    it("closed at the ceremony", () => expect(tradeAccess({ ...base, now: new Date("2026-12-04T20:00:01Z") })).toBe("closed"))
    it("closed once results are released", () => expect(tradeAccess({ ...base, releasedAt: "2026-12-02T11:00:00Z" })).toBe("closed"))
    it("committee can trade while a main ballot is open", () => expect(tradeAccess({ ...base, isCommittee: true })).toBe("open"))
    it("committee is view only after ballots close", () => expect(tradeAccess({ ...base, isCommittee: true, mainBallotOpen: false })).toBe("committee_view"))
    it("closed wins over everything", () => expect(tradeAccess({ ...base, submitted: false, now: new Date("2026-12-05T00:00:00Z") })).toBe("closed"))
})
