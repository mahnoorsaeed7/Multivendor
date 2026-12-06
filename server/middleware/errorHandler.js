export const errorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const statusCode = Number(error.statusCode || error.status) || 500;
  const isServerError = statusCode >= 500;
  const message =
    isServerError && process.env.NODE_ENV === "production"
      ? "Internal server error"
      : error.message || "Request failed";

  if (isServerError) {
    console.error("Unhandled request error:", error);
  }

  return res.status(statusCode).json({
    success: false,
    message,
  });
};
