import "server-only";
import Stripe from "stripe";
export const stripe = () => {
  const k = process.env.STRIPE_SECRET_KEY;
  if (!k) throw new Error("Stripe is not configured");
  return new Stripe(k);
};
