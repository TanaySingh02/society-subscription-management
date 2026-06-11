export const FRONTEND_URL =
  process.env.FRONTEND_URL || "http://localhost:3000";

export const BACKEND_URL =
  process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 8000}`;

export const isProduction = process.env.NODE_ENV === "production";

export const authCookieOptions = {
  httpOnly: true,
  sameSite: isProduction ? "none" : "lax",
  secure: isProduction,
  path: "/",
};
