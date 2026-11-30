import OscarLogo, { type LogoSize, type LogoTone } from "../components/OscarLogo"
import { stickerSrc } from "../lib/stickers"
import { useVoteStickers } from "./useVoteSticker"

const SIZE: Partial<Record<LogoSize, string>> = { xxsmall: "size-7 -bottom-2.5 -right-3", xsmall: "size-9 -bottom-3 -right-4", small: "size-12 -bottom-3 -right-5" }

/** The logo, with the member's voting sticker on its bottom right once they've voted on the open ballot. */
export function StickerLogo({ size, tone }: { size: Extract<LogoSize, "xxsmall" | "xsmall" | "small">; tone?: LogoTone }) {
    const { logo } = useVoteStickers()
    return (
        <span className="relative mx-auto block w-fit">
            <OscarLogo size={size} decorative tone={tone} />
            {logo && <img src={stickerSrc(logo)} alt="" aria-hidden className={`pointer-events-none absolute -rotate-[8deg] ${SIZE[size]}`} />}
        </span>
    )
}
