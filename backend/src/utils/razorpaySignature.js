import crypto from "node:crypto";
import { env } from "../config/env.js";

function timingSafeHexEqual(expectedHex, actualSignature) {
  if (typeof actualSignature !== "string" || actualSignature.length === 0) {
    return false;
  }

  const normalizedActual = actualSignature.trim().toLowerCase();
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const actualBuf = Buffer.from(normalizedActual, "utf8");

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Verifies Razorpay checkout callback signature against the orderId stored in our DB.
 */
export function verifyPaymentSignature({ storedOrderId, paymentId, signature }) {
  if (!storedOrderId || !paymentId || !signature) {
    return false;
  }

  const payload = `${storedOrderId}|${paymentId}`;
  const expectedHex = crypto
    .createHmac("sha256", env.RAZORPAY_KEY_SECRET)
    .update(payload)
    .digest("hex")
    .toLowerCase();

  return timingSafeHexEqual(expectedHex, signature);
}

/**
 * Verifies Razorpay webhook x-razorpay-signature against the raw request body Buffer.
 */
export function verifyWebhookSignature(rawBodyBuffer, signature) {
  if (!rawBodyBuffer || !signature) {
    return false;
  }

  const expectedHex = crypto
    .createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBodyBuffer)
    .digest("hex")
    .toLowerCase();

  return timingSafeHexEqual(expectedHex, signature);
}
