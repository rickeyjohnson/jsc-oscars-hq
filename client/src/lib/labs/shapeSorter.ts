import type { PebbleName } from "../../ui/tokens"

/** Shape sorter: fit each block into the hole with its own shape, like the toy for little kids. */
export const SHAPES = ["circle", "square", "triangle", "star", "heart", "hexagon"] as const
export type ShapeId = (typeof SHAPES)[number]

export type Piece = { id: string; shape: ShapeId; pebble: PebbleName }
export type Round = { holes: ShapeId[]; pieces: Piece[] }

const PEBBLES: Record<ShapeId, PebbleName> = { circle: "sky", square: "tangerine", triangle: "lime", star: "lemon", heart: "strawberry", hexagon: "grape" }

export const tryFit = (piece: ShapeId, hole: ShapeId | null): boolean => hole !== null && piece === hole

function shuffle<T>(items: readonly T[], rand: () => number): T[] {
    const a = [...items]
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1))
        ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
}

export function makeRound(rand: () => number = Math.random): Round {
    return {
        holes: shuffle(SHAPES, rand),
        pieces: shuffle(SHAPES, rand).map((shape) => ({ id: `p-${shape}`, shape, pebble: PEBBLES[shape] })),
    }
}
