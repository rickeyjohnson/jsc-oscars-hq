import { useState } from "react"
import { ShoppingBag } from "lucide-react"
import { ShopList } from "../components/shop/ShopList"
import { Card } from "../ui/Card"
import { TabBar } from "../ui/TabBar"
import type { PurchaseView } from "../api/shop"

const bought: PurchaseView[] = [
    { id: "1", itemId: "larry_refill", status: "active", payload: {}, price: 15, createdAt: "", userId: "u", seasonId: "s" },
    { id: "2", itemId: "name_flair", status: "pending", payload: { text: "Big Cheese", custom: true }, price: 40, createdAt: "", userId: "u", seasonId: "s" },
]

function Screen({ balance, released }: { balance: number; released: boolean }) {
    return (
        <div className="space-y-4">
            <p className="flex items-center gap-2 text-title-2 font-bold"><ShoppingBag aria-hidden className="size-6" />Shop</p>
            <Card>
                <p className="text-footnote text-label-2">Your credits</p>
                <p className="text-stat font-display tabular-nums">{balance}</p>
            </Card>
            <ShopList balance={balance} released={released} purchases={bought} onBuy={() => {}} />
        </div>
    )
}

/** Dev-only mock of the Shop: the real item cards on a desktop frame and a phone frame, before and after the reveal. */
export default function ShopMock() {
    const [released, setReleased] = useState(false)
    return (
        <div className="min-h-dvh bg-surface-2 p-6">
            <div className="mx-auto max-w-6xl space-y-6">
                <div className="flex items-center gap-3">
                    <h1 className="text-title-1 font-bold">Shop mock</h1>
                    <button type="button" className="min-h-11 rounded-control bg-surface px-4 text-callout font-bold" onClick={() => setReleased(!released)}>
                        {released ? "After the reveal" : "Before the reveal"}
                    </button>
                </div>
                <div className="grid gap-8 lg:grid-cols-[1fr_390px]">
                    <div className="rounded-card bg-bg p-6"><Screen balance={released ? 180 : 62} released={released} /></div>
                    <div className="mx-auto w-[390px] max-w-full overflow-hidden rounded-card border border-sep bg-bg">
                        <div className="max-h-[780px] space-y-4 overflow-y-auto p-4"><Screen balance={released ? 180 : 62} released={released} /></div>
                        <TabBar active="you" />
                    </div>
                </div>
            </div>
        </div>
    )
}
