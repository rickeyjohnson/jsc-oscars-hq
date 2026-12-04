import { useCosmetic } from "../lib/shop/cosmetics"

/** A member's shop title, shown after their name. Nothing when they have none. */
export function Flair({ memberId, name }: { memberId?: string; name: string }) {
    const c = useCosmetic({ memberId, name })
    if (!c?.flair) return null
    return <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 align-middle text-caption-1 font-bold text-label-2">{c.flair}</span>
}
