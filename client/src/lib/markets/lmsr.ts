// Logarithmic market maker (LMSR). Mirrors the SQL in supabase/migrations/20261201000200_markets_functions.sql; keep them in step.
// q[i] = shares outstanding for outcome i. A share pays 1 credit (100c) if its outcome wins. Shares can be any fraction.

/** Liquidity: bigger means prices move less per credit. */
export const LIQ = 40

export const cost = (q: number[]): number => LIQ * Math.log(q.reduce((t, v) => t + Math.exp(v / LIQ), 0))

export function prices(q: number[]): number[] {
    const sum = q.reduce((t, v) => t + Math.exp(v / LIQ), 0)
    return q.map((v) => Math.exp(v / LIQ) / sum)
}

/** A q that produces these prices (prices must sum to 1). */
export const qFromPrices = (p: number[]): number[] => p.map((v) => LIQ * Math.log(v))

const withQ = (q: number[], i: number, d: number) => q.map((v, j) => (j === i ? v + d : v))

/** Shares you get for spending `credits` on outcome `i`. */
export function sharesForCredits(q: number[], i: number, credits: number): number {
    if (credits <= 0) return 0
    const base = cost(q)
    let lo = 0
    let hi = credits * 100
    for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2
        if (cost(withQ(q, i, mid)) - base < credits) lo = mid
        else hi = mid
    }
    return lo
}

/** Credits you get back for selling `shares` of outcome `i`. */
export const creditsForShares = (q: number[], i: number, shares: number): number => (shares <= 0 ? 0 : cost(q) - cost(withQ(q, i, -shares)))

/** The q for a new outcome so that, once appended, it prices at `price` (e.g. 0.03). */
export function qForNewOutcome(q: number[], price: number): number {
    const s = q.reduce((t, v) => t + Math.exp(v / LIQ), 0)
    return LIQ * Math.log((price * s) / (1 - price))
}
