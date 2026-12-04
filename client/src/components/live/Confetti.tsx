import { useMemo } from "react"

const COLORS = ["#f5c542", "#ff5d73", "#4cc9a0", "#5b8cff", "#c77dff"]

/** One-shot confetti over its parent. "fall" rains from the top; "burst" shoots up from the bottom corners and arcs back down
 *  after `delay` seconds. Reduce motion flattens the animation globally. */
export function Confetti({ count = 80, burst = false, delay = 0 }: { count?: number; burst?: boolean; delay?: number }) {
    const bits = useMemo(
        () =>
            Array.from({ length: count }, (_, i) => {
                const fromLeft = i % 2 === 0
                return {
                    left: Math.random() * 100,
                    delay: Math.random() * (burst ? 0.35 : 0.8) + delay,
                    dur: burst ? 2.4 + Math.random() * 1.4 : 2.2 + Math.random() * 1.8,
                    drift: (Math.random() - 0.5) * 160,
                    // cannons in the bottom corners: aim inward, rise 30 to 75% of the height, then fall
                    side: fromLeft ? "0%" : "100%",
                    dx: (fromLeft ? 1 : -1) * (5 + Math.random() * 40),
                    peak: 30 + Math.random() * 45,
                    spin: 360 + Math.random() * 720,
                    color: COLORS[i % COLORS.length],
                    w: 6 + Math.random() * 7,
                }
            }),
        [count, burst, delay],
    )
    return (
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            {bits.map((b, i) => (
                <span
                    key={i}
                    className={`absolute block rounded-[2px] ${burst ? "confetti-burst-bit bottom-0" : "confetti-bit top-0"}`}
                    style={{
                        ...(burst ? { left: b.side } : { left: `${b.left}%` }),
                        width: b.w,
                        height: b.w * 1.6,
                        background: b.color,
                        animationDelay: `${b.delay}s`,
                        animationDuration: `${b.dur}s`,
                        ["--drift" as string]: `${b.drift}px`,
                        ["--dx" as string]: `${b.dx}vw`,
                        ["--peak" as string]: `${b.peak}vh`,
                        ["--spin" as string]: `${b.spin}deg`,
                    }}
                />
            ))}
        </div>
    )
}
