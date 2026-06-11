import generateToken from "../utils/generateToken.js";
import { FRONTEND_URL, authCookieOptions } from "../config/env.js";

export const googleCallback = (req, res) => {
  const user = req.user;

  const token = generateToken(user.id);

  res.cookie("admin-token", token, {
    maxAge: 7 * 24 * 60 * 60 * 1000,
    ...authCookieOptions,
  });

  res.redirect(`${FRONTEND_URL}/admin/dashboard`);
};

export const logoutAdmin = (req, res) => {
  res.clearCookie("admin-token", {
    ...authCookieOptions,
  });
  res.json({ message: "Logged out" });
};

//OAuth authentication is redirect-based. After Google authenticates the user, it redirects to our backend callback. From there we generate a JWT and redirect the user back to the frontend with the token so the SPA can store it and authenticate future requests.

// Controller returns
// {
//  "token": "JWT_TOKEN",
//  "user": {
//    "id": 1,
//    "email": "admin@gmail.com",
//    "role": "admin"
//  }
// }
