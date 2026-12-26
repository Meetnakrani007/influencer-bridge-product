import { HTTP_STATUS } from "../constants/httpStatus.js";
import * as searchService from "../services/search.service.js";

export async function filterSearchController(req, res, next) {
  try {
    const data = await searchService.searchInfluencersByFilters(req.query);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function chatSearchController(req, res, next) {
  try {
    const data = await searchService.searchInfluencersByChat(req.body);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}
