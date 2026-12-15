import "server-only";
import { cfg } from "./util";
/** Surcharge only credit cards. Debit, prepaid and unknown get no fee. */
export const cardFee = (subtotal: number, funding: string | null | undefined) =>
  funding === "credit" ? Math.round((subtotal * cfg.cardFeePct) / 100) : 0;
