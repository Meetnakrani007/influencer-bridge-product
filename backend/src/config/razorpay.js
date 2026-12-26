import Razorpay from "razorpay";
import { env } from "./env.js";

const hasRealKeys =
  env.RAZORPAY_KEY_ID &&
  env.RAZORPAY_KEY_SECRET &&
  !env.RAZORPAY_KEY_ID.includes("placeholder") &&
  !env.RAZORPAY_KEY_SECRET.includes("placeholder");

if (!hasRealKeys) {
  console.warn(
    "[Razorpay] RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is missing or a placeholder. Order creation will fail until real keys are set."
  );
}

export const razorpayClient = new Razorpay({
  key_id: env.RAZORPAY_KEY_ID,
  key_secret: env.RAZORPAY_KEY_SECRET,
});
