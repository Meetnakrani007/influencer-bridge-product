import { HTTP_STATUS } from "../constants/httpStatus.js";
import User from "../models/User.model.js";
import { issueAndStoreTokens, sanitizeUser } from "../services/auth.service.js";
import * as subscriptionService from "../services/subscription.service.js";

export async function getSubscriptionStatusController(req, res, next) {
  try {
    const data = await subscriptionService.getSubscriptionStatusForUser(
      req.user.userId
    );
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function createRenewalOrderController(req, res, next) {
  try {
    // Strictly ignore any client-supplied amount/price
    const data = await subscriptionService.createRenewalOrder(req.user.userId);
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function verifyRenewalOrderController(req, res, next) {
  try {
    const result = await subscriptionService.verifyRenewalOrder(
      req.user.userId,
      req.body
    );

    const user = await User.findById(req.user.userId);
    const tokens = await issueAndStoreTokens(user, result.profile);
    const subscription = await subscriptionService.getSubscriptionStatusForUser(
      req.user.userId
    );

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: result.alreadyPaid
        ? "Subscription order was already verified."
        : "Monthly creator subscription activated.",
      data: {
        user: sanitizeUser(user),
        profile: result.profile,
        subscription,
        transaction: result.transaction,
        ...tokens,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getGlobalPricingController(_req, res, next) {
  try {
    const data = await subscriptionService.getGlobalPricing();
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateGlobalPricingController(req, res, next) {
  try {
    const data = await subscriptionService.updateGlobalPricing(
      req.body.defaultInfluencerMonthlyPrice
    );
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Global monthly creator price updated.",
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateInfluencerCustomPriceController(req, res, next) {
  try {
    const data = await subscriptionService.updateInfluencerCustomPrice({
      influencerId: req.params.id,
      adminUserId: req.user.userId,
      nextCycleAmount: req.body.nextCycleAmount,
      reason: req.body.reason,
      resetAfterPayment: req.body.resetAfterPayment,
    });
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Creator custom next-cycle pricing updated.",
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function subscriptionSweepController(_req, res, next) {
  try {
    const data = await subscriptionService.runSubscriptionSweep();
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function subscriptionWebhookController(req, res, next) {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const result = await subscriptionService.handleSubscriptionWebhook(
      req.body,
      signature
    );
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}
