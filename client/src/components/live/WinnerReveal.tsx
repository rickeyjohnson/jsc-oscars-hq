import { avatarFallback } from "../../ui/logic/avatar"
import { PEBBLE_CLASS } from "../../ui/logic/pebble"
import { initials } from "../../ui/logic/avatar"
import { Confetti } from "./Confetti"

export type WinnerFace = { id: string; name: string; photo?: string | null }

/** The winner moment on the live screen, laid over the (blurred) graph: a big photo circle pops in the middle, shakes, and confetti bursts from it.
 *  `faces` is one person, several for a tie, or the members of a winning group. Without a photo it falls back to the colored initials. */
export function WinnerReveal({ faces, name, category }: { faces: WinnerFace[]; name: string; category: string }) {
    const shown = faces.slice(0, 4)
    const size = shown.length > 2 ? "size-28 sm:size-44" : shown.length === 2 ? "size-44 sm:size-64" : "size-56 sm:size-[22rem]"
    return (
        <div role="status" aria-label={`Winner: ${name}`} className="absolute inset-0 z-10 grid place-items-center overflow-hidden bg-bg/40 backdrop-blur-[9px]">
            <Confetti burst count={140} delay={0.7} />
            <div className="flex flex-col items-center gap-8 px-6 text-center">
                <p className="text-title-2 font-bold uppercase tracking-widest text-danger">Winner</p>
                <div className="winner-shake">
                    <div className="winner-pop flex items-center justify-center -space-x-6">
                        {shown.map((f) => {
                            const peb = PEBBLE_CLASS[avatarFallback(f.id)]
                            return f.photo ? (
                                <img key={f.id} src={f.photo} alt="" className={`${size} rounded-full object-cover shadow-2xl ring-8 ring-bg`} />
                            ) : (
                                <span key={f.id} aria-hidden className={`${size} grid place-items-center rounded-full font-display text-large-title shadow-2xl ring-8 ring-bg ${peb.bg} ${peb.text}`}>
                                    {initials(f.name)}
                                </span>
                            )
                        })}
                    </div>
                </div>
                <h1 className={`max-w-5xl font-display ${name.length > 28 ? "text-title-1" : "text-large-title sm:text-[4rem] sm:leading-none"}`}>{name}</h1>
                <p className="text-title-3 text-label-2">{category}</p>
            </div>
        </div>
    )
}
