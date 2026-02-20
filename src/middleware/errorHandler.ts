import type { Request, Response, NextFunction } from "express";

export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const isProduction = process.env.NODE_ENV === "production";

  console.error(err);

  if (err.isOperational) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
  }

  if (err.code === "23505") {
    return res.status(400).json({
      success: false,
      message: "Resource already exists",
    });
  }

  res.status(500).json({
    success: false,
    message: isProduction ? "Internal Server Error" : err.message,
  });
}
