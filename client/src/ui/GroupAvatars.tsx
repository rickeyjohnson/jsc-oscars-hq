import { useMemo } from "react"
import { Avatar } from "./Avatar"
import { useMemberDirectory } from "./useMemberDirectory"
import { memberFaces } from "../lib/memberAvatar"
import type { AvatarSize } from "./logic/variants"

const OVERLAP: Record<number, string> = { 24: "-space-x-2", 32: "-space-x-2.5", 40: "-space-x-3", 56: "-space-x-4", 72: "-space-x-5", 96: "-space-x-6" }

/** A group's members as overlapping faces (first `max`, then +N). Photos load from the member directory, else initials. */
export function GroupAvatars({ memberIds, size = 40, max = 3, ringClass = "ring-surface", label, names }: { memberIds: string[]; /** Known names by member id, used until the directory loads. */ names?: Record<string, string>; size?: AvatarSize; max?: number; ringClass?: string; label?: string }) {
    const dir = useMemberDirectory()
    const f = useMemo(() => memberFaces(dir), [dir])
    const nameOf = (id: string) => (dir ?? []).find((m) => m.id === id)?.name ?? names?.[id] ?? "?"
    const shown = memberIds.slice(0, max)
    const extra = memberIds.length - shown.length
    const box = `size-[${size}px]`
    return (
        <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={`inline-flex shrink-0 items-center ${OVERLAP[size]}`}>
            {shown.map((id) => (
                <span key={id} className={`inline-flex rounded-full ring-2 ${ringClass}`}>
                    <Avatar id={f.keyFor({ memberId: id, name: nameOf(id) })} name={nameOf(id)} src={f.photoFor({ memberId: id, name: nameOf(id) })} size={size} decorative />
                </span>
            ))}
            {extra > 0 && (
                <span style={{ width: size, height: size }} className={`inline-flex shrink-0 items-center justify-center rounded-full bg-fill text-footnote font-bold text-label ring-2 ${ringClass} ${box}`}>
                    +{extra}
                </span>
            )}
        </span>
    )
}
