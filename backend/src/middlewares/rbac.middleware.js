import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../utils/AppError.js";

export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(HTTP_STATUS.UNAUTHORIZED, "Authentication required"));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          HTTP_STATUS.FORBIDDEN,
          "You do not have permission to access this resource"
        )
      );
    }

    return next();
  };
}
