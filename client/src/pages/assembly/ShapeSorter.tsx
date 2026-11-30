import { useRef, useState, type PointerEvent } from "react"
import { useUserData } from "../../context/UserContenxt"
import { isAssembly } from "../../lib/assembly"
import { makeRound, tryFit, type Piece, type ShapeId } from "../../lib/labs/shapeSorter"
import { Button } from "../../ui/Button"
import { Card } from "../../ui/Card"
import { NotFound } from "../../ui/NotFound"
import { Screen } from "../../ui/Screen"
import { PEBBLE_FILL } from "../../ui/logic/pebble"

const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

/** One outline per shape, drawn in a 100 by 100 box. Used for both the holes and the blocks. */
function ShapeSvg({ shape, className }: { shape: ShapeId; className: string }) {
    const body =
        shape === "circle" ? <circle cx="50" cy="50" r="40" /> :
        shape === "square" ? <rect x="12" y="12" width="76" height="76" rx="8" /> :
        shape === "triangle" ? <polygon points="50,10 92,86 8,86" strokeLinejoin="round" /> :
        shape === "star" ? <polygon points="50,8 61,38 93,38 67,57 77,90 50,70 23,90 33,57 7,38 39,38" strokeLinejoin="round" /> :
        shape === "heart" ? <path d="M50 88 C10 60 8 30 28 20 C40 14 50 24 50 32 C50 24 60 14 72 20 C92 30 90 60 50 88 Z" /> :
        <polygon points="50,8 88,29 88,71 50,92 12,71 12,29" strokeLinejoin="round" />
    return (
        <svg viewBox="0 0 100 100" aria-hidden className={className}>
            {body}
        </svg>
    )
}

const label = (s: ShapeId) => s[0].toUpperCase() + s.slice(1)

function Block({ piece, selected, onSelect, onDrop }: { piece: Piece; selected: boolean; onSelect: () => void; onDrop: (shape: ShapeId | null, el: HTMLElement) => void }) {
    const [off, setOff] = useState<{ x: number; y: number } | null>(null)
    const start = useRef<{ x: number; y: number } | null>(null)
    const moved = useRef(false)
    const down = (e: PointerEvent<HTMLButtonElement>) => {
        start.current = { x: e.clientX, y: e.clientY }
        moved.current = false
        e.currentTarget.setPointerCapture?.(e.pointerId)
    }
    const move = (e: PointerEvent<HTMLButtonElement>) => {
        if (!start.current) return
        const dx = e.clientX - start.current.x
        const dy = e.clientY - start.current.y
        if (Math.abs(dx) + Math.abs(dy) > 6) moved.current = true
        setOff({ x: dx, y: dy })
    }
    const up = (e: PointerEvent<HTMLButtonElement>) => {
        const el = e.currentTarget
        if (start.current && moved.current) {
            const holeEl = document.elementsFromPoint?.(e.clientX, e.clientY).find((n) => (n as HTMLElement).dataset?.hole) as HTMLElement | undefined
            onDrop((holeEl?.dataset.hole as ShapeId | undefined) ?? null, el)
        }
        start.current = null
        setOff(null)
    }
    return (
        <button
            type="button"
            aria-label={`${label(piece.shape)} block`}
            aria-pressed={selected}
            onClick={() => {
                if (!moved.current) onSelect()
            }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => {
                start.current = null
                setOff(null)
            }}
            className={`grid size-20 touch-none cursor-grab select-none place-items-center rounded-card bg-surface-2 active:cursor-grabbing ${selected ? "ring-2 ring-accent" : ""} ${off ? "relative z-10" : "transition-transform motion-reduce:transition-none"}`}
            style={off ? { transform: `translate(${off.x}px, ${off.y}px) scale(1.08)` } : undefined}
        >
            <ShapeSvg shape={piece.shape} className={`size-14 ${PEBBLE_FILL[piece.pebble]} stroke-none`} />
        </button>
    )
}

export function Game() {
    const [round, setRound] = useState(() => makeRound())
    const [placed, setPlaced] = useState<Set<ShapeId>>(new Set())
    const [selected, setSelected] = useState<string | null>(null)
    const [misses, setMisses] = useState(0)
    const [note, setNote] = useState("Fit each block into the hole with its shape.")
    const done = placed.size === round.holes.length

    const attempt = (piece: Piece, hole: ShapeId | null, el?: HTMLElement) => {
        if (tryFit(piece.shape, hole)) {
            setPlaced((p) => new Set(p).add(piece.shape))
            setSelected(null)
            setNote(placed.size + 1 === round.holes.length ? "All fit! Nice sorting." : `${label(piece.shape)} fits.`)
        } else {
            setMisses((m) => m + 1)
            setSelected(null)
            setNote(hole ? `That's a ${hole}. This block is a ${piece.shape}.` : "Drop it right on a hole.")
            if (!reduced()) el?.animate?.([{ transform: "translateX(0)" }, { transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "translateX(0)" }], { duration: 260 })
        }
    }
    const reset = () => {
        setRound(makeRound())
        setPlaced(new Set())
        setSelected(null)
        setMisses(0)
        setNote("Fit each block into the hole with its shape.")
    }
    const pick = round.pieces.find((p) => p.id === selected) ?? null
    const tray = round.pieces.filter((p) => !placed.has(p.shape))

    return (
        <div className="mx-auto max-w-xl space-y-4">
            <p role="status" className="text-center text-callout text-label-2">
                {note}
            </p>
            <Card className="!p-4">
                <div className="grid grid-cols-3 gap-3 rounded-card bg-surface-2 p-3">
                    {round.holes.map((shape) => {
                        const filled = placed.has(shape)
                        const piece = round.pieces.find((p) => p.shape === shape)!
                        return (
                            <button
                                key={shape}
                                type="button"
                                data-hole={shape}
                                aria-label={filled ? `${label(shape)} hole, filled` : `${label(shape)} hole`}
                                disabled={filled}
                                onClick={() => pick && attempt(pick, shape)}
                                className={`grid aspect-square place-items-center rounded-card bg-bg ${pick && !filled ? "ring-2 ring-accent" : ""}`}
                            >
                                <ShapeSvg shape={shape} className={filled ? `size-4/5 ${PEBBLE_FILL[piece.pebble]} stroke-none` : "size-4/5 fill-surface-2 stroke-sep"} />
                            </button>
                        )
                    })}
                </div>
            </Card>
            {done ? (
                <Card className="space-y-3 text-center">
                    <p className="text-title-3 font-bold">All fit!</p>
                    <p className="text-callout text-label-2">{misses === 0 ? "No misses at all." : `${misses} ${misses === 1 ? "miss" : "misses"}.`}</p>
                    <Button onClick={reset}>Play again</Button>
                </Card>
            ) : (
                <>
                    <div className="flex flex-wrap justify-center gap-3" aria-label="Blocks">
                        {tray.map((p) => (
                            <Block key={p.id} piece={p} selected={selected === p.id} onSelect={() => setSelected(selected === p.id ? null : p.id)} onDrop={(hole, el) => attempt(p, hole, el)} />
                        ))}
                    </div>
                    <p className="text-center text-footnote text-label-2">Drag a block onto a hole, or tap a block and then a hole.</p>
                </>
            )}
        </div>
    )
}

/** The Assembly's lab: a shape sorter. Only Dakarai and Anthony can open it. */
export default function ShapeSorter() {
    const { member } = useUserData()
    if (!isAssembly(member?.name)) return <NotFound />
    return (
        <Screen title="Shape sorter" back={{ to: "/app/profile", label: "You" }}>
            <Game />
        </Screen>
    )
}
