import express from "express";
import passport from "passport";
import { googleCallback, logoutAdmin } from "../controllers/authController.js";
import { FRONTEND_URL } from "../config/env.js";
import {
  register,
  login,
  logoutResident,
} from "../controllers/residentAuth.controller.js";
const router = express.Router();

router.get(
  "/google",
  passport.authenticate("google", {
    scope: ["profile", "email"],
  }),
);

router.get(
  "/google/callback",
  passport.authenticate("google", {
    session: false,
    failureRedirect: `${FRONTEND_URL}/admin/login`,
  }),
  googleCallback,
);

router.post("/register", register);
router.post("/login", login);
router.post("/logout", logoutResident);
router.post("/admin/logout", logoutAdmin);

export default router;
