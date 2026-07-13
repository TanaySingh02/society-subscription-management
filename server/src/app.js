import cors from "cors";
import express from "express";
import passport from "passport";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import reportsRoutes from "./routes/reports.routes.js";
import { configurePassport } from "./config/passport.js";
import { FRONTEND_URL, validateServerEnv } from "./config/env.js";
import flatRoutes from "./routes/flats.routes.js";
import residentRoutes from "./routes/resident.routes.js";
import subscriptionRoutes from "./routes/subscriptions.routes.js";
import subscriptionPlansRoutes from "./routes/subscriptionPlans.routes.js";

const PORT = process.env.PORT || 8000;

const app = express();

validateServerEnv();
configurePassport();

app.use(
  cors({
    origin: FRONTEND_URL,
    credentials: true,
  }),
);

app.use(express.json());
app.use(cookieParser());

app.use(passport.initialize());

app.get("/", (req, res) => {
  res.json({ ok: true, service: "society-subscription-management-api" });
});

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", reportsRoutes);

app.use("/api/flats", flatRoutes);

app.use("/api/resident", residentRoutes);

app.use("/api/subscriptions", subscriptionRoutes);
app.use("/api/subscription-plans", subscriptionPlansRoutes);

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
