import { HTTP_STATUS } from "../constants/httpStatus.js";
import * as vectorStore from "../services/vectorStore.service.js";

export async function retrieveBotContextController(req, res, next) {
  try {
    const result = await vectorStore.retrieveRoleScopedContext({
      user: req.user,
      query: req.body.query,
      topK: req.body.topK,
      monthKey: req.body.monthKey,
    });
    const {
      _candidatesInternal,
      _isExpiredInfluencer,
      _constraints,
      ...publicData
    } = result;
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      data: publicData,
    });
  } catch (err) {
    return next(err);
  }
}

export async function queryBotController(req, res, next) {
  try {
    const data = await vectorStore.answerRoleScopedQuery({
      user: req.user,
      query: req.body.query,
      topK: req.body.topK,
      monthKey: req.body.monthKey,
      history: req.body.history,
    });
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminBotStatsController(_req, res, next) {
  try {
    const data = await vectorStore.getVectorStoreStats();
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function reindexAdminBotController(req, res, next) {
  try {
    const data = await vectorStore.reindexAllVectorChunks(req.body?.monthKey);
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Role-based vector store reindexed.",
      data,
    });
  } catch (err) {
    return next(err);
  }
}
