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

export const validateServerEnv = () => {
  if (!isProduction) return;

  const required = [
    "DATABASE_URL",
    "JWT_SECRET",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "FRONTEND_URL",
    "BACKEND_URL",
  ];

  const missing = required.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
};
