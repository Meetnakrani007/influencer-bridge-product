import { HTTP_STATUS } from "../constants/httpStatus.js";
import {
  completeInfluencerRegistration,
  handleRazorpayWebhook,
  initiateInfluencerPayment,
} from "../services/payment.service.js";

export async function initiateInfluencerPaymentHandler(req, res, next) {
  try {
    const data = await initiateInfluencerPayment(req.body);
    return res.status(HTTP_STATUS.CREATED).json({
      status: "success",
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function completeInfluencerRegistrationHandler(req, res, next) {
  try {
    const data = await completeInfluencerRegistration(req.body);
    return res.status(HTTP_STATUS.CREATED).json({
      status: "success",
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function razorpayWebhookHandler(req, res, next) {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const eventId = req.headers["x-razorpay-event-id"] || null;
    const data = await handleRazorpayWebhook(req.body, signature, eventId);
    return res.status(HTTP_STATUS.OK).json({
      status: "success",
      data,
    });
  } catch (err) {
    return next(err);
  }
}
