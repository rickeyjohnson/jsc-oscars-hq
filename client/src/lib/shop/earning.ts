/** A higher-or-lower streak pays 1 credit on every multiple of 3. The server decides; this only drives the "+1" hint. */
export const creditsForStreak = (streak: number): number => (streak > 0 && streak % 3 === 0 ? 1 : 0)

export const DAILY_CAP = 20
export const JACKPOT_CREDITS = 2

export const describeEarning = (): string => `Higher or lower pays 1 credit for every 3 in a row. A slot jackpot pays ${JACKPOT_CREDITS}. Games pay at most ${DAILY_CAP} a day. Markets are the way to get rich.`
