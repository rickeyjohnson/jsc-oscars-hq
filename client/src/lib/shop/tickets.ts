import type { PurchaseView } from "../../api/shop"

/** A short code to read out loud: the first 6 characters of the purchase id. */
export const ticketCode = (p: Pick<PurchaseView, "id">): string => p.id.replace(/-/g, "").slice(0, 6).toUpperCase()
export const isTicket = (p: Pick<PurchaseView, "itemId">): boolean => p.itemId === "speech_ticket"
export const ticketState = (p: Pick<PurchaseView, "status">): "Ready" | "Redeemed" => (p.status === "redeemed" ? "Redeemed" : "Ready")
