import { HTTP_STATUS } from "../constants/httpStatus.js";
import * as faqService from "../services/faq.service.js";

export async function listPublicFaqsController(req, res, next) {
  try {
    const items = await faqService.listPublicFaqs(req.query);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data: { items },
    });
  } catch (err) {
    next(err);
  }
}

export async function createFaqController(req, res, next) {
  try {
    const faq = await faqService.createFaq(req.body);
    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      data: { faq },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateFaqController(req, res, next) {
  try {
    const faq = await faqService.updateFaq(req.params.id, req.body);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data: { faq },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteFaqController(req, res, next) {
  try {
    const data = await faqService.deleteFaq(req.params.id);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}
