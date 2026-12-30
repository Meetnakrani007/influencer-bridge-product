import Razorpay from "razorpay";
import { env } from "./env.js";

function isRealValue(val) {
  const clean = String(val || "").trim();
  return (
    clean.length > 0 &&
    !/(placeholder|your_|dummy|replace_me|changeme)/i.test(clean)
  );
}

export const hasRealRazorpayKeys =
  isRealValue(env.RAZORPAY_KEY_ID) && isRealValue(env.RAZORPAY_KEY_SECRET);

if (!hasRealRazorpayKeys) {
  console.warn(
    "[Razorpay] RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is missing or a placeholder. Real Razorpay Checkout orders will be unavailable until valid keys are set."
  );
}

export const razorpayClient = hasRealRazorpayKeys
  ? new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    })
  : null;
