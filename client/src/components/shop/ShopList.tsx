import { ITEM_LIMIT, SHOP, itemStatus, type ItemStatus, type ShopItem } from "../../lib/shop/catalog"
import type { PurchaseView } from "../../api/shop"
import { Button } from "../../ui/Button"
import { Card } from "../../ui/Card"
import { Chip } from "../../ui/Chip"

const LABEL: Record<ItemStatus, string> = { buy: "Buy", locked_until_reveal: "Opens after the reveal", too_poor: "Not enough credits", limit_reached: "Already have it" }
const TOKENS = new Set(["extra_vote", "myoc_auto"])
const STATE_TAG: Partial<Record<PurchaseView["status"], string>> = { pending: "Pending approval", rejected: "Refunded", redeemed: "Redeemed", used: "Used" }

/** The item cards: balance in, purchases in, a tap out. Shared by the Shop page and its dev mock. */
export function ShopList({ balance, released, purchases, onBuy }: { balance: number; released: boolean; purchases: PurchaseView[]; onBuy: (item: ShopItem) => void }) {
    const owned: Record<string, number> = {}
    for (const p of purchases) if (p.status !== "rejected") owned[p.itemId] = (owned[p.itemId] ?? 0) + 1
    return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SHOP.map((item) => {
                const status = itemStatus(item, { released, balance, ownedThisSeason: owned[item.id] ?? 0, limit: ITEM_LIMIT[item.id] ?? null })
                const tag = purchases.filter((p) => p.itemId === item.id).map((p) => (TOKENS.has(p.itemId) && p.status === "active" ? "Token ready" : STATE_TAG[p.status])).find(Boolean)
                return (
                    <Card key={item.id}>
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-callout font-bold">{item.name}</p>
                                <p className="mt-1 text-footnote text-label-2">{item.blurb}</p>
                            </div>
                            <span className="shrink-0 text-callout font-bold tabular-nums">{item.price}</span>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-2">
                            {tag ? <Chip>{tag}</Chip> : <span />}
                            <Button size="sm" variant={status === "buy" ? "primary" : "secondary"} disabled={status !== "buy"} onClick={() => onBuy(item)}>
                                {LABEL[status]}
                            </Button>
                        </div>
                    </Card>
                )
            })}
        </div>
    )
}
