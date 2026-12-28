import { Request, Response, NextFunction } from "express";

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  console.error("❌ Error:", err.message);

  const isProd = process.env.NODE_ENV === "production";
  const status = (err as any).status ?? 500;

  // Mongoose validation errors
  if (err.name === "ValidationError") {
    res.status(400).json({
      message: "Validation error",
      errors: isProd ? undefined : (err as any).errors,
    });
    return;
  }

  // Mongoose invalid ObjectId cast errors
  if (err.name === "CastError") {
    res.status(400).json({ message: "Invalid resource identifier" });
    return;
  }

  // Mongoose duplicate key errors
  if ((err as any).code === 11000) {
    res.status(409).json({ message: "A record with that value already exists" });
    return;
  }

  // JWT errors
  if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    res.status(401).json({ message: "Authentication failed. Please log in again." });
    return;
  }

  // Multer file size / upload errors
  if (err.name === "MulterError") {
    if ((err as any).code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ message: "File too large. Please upload a smaller file." });
      return;
    }
    res.status(400).json({ message: err.message });
    return;
  }

  // File filter validation errors
  if (
    err.message?.includes("Only PDF files are allowed") ||
    err.message?.includes("Only image files are allowed") ||
    err.message?.includes("Only audio files are allowed")
  ) {
    res.status(400).json({ message: err.message });
    return;
  }

  // CORS origin rejection
  if (err.message === "Origin not allowed by CORS") {
    res.status(403).json({ message: "Origin not allowed" });
    return;
  }

  res.status(status).json({
    message: status < 500 || !isProd ? (err.message || "Internal server error") : "Internal server error",
    ...(isProd ? {} : { stack: err.stack }),
  });
}
