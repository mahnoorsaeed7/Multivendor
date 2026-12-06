import jwt from "jsonwebtoken";
import User from "../models/User.js";

export const authenticate = async (req, res, next) => {
  try {
    const token = req.cookies.session;

    if (!token) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const decoded = jwt.verify(
      token,
      process.env.SESSION_SECRET
    );

    const user = await User.findById(decoded.userId)
      .select("-__v -googleId");

    if (!user) {
      return res.status(401).json({
        message: "User no longer exists",
      });
    }

    if (user.accountStatus === "suspended") {
      return res.status(403).json({
        message: "Your account has been suspended",
      });
    }

    req.user = user;

    next();
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired session",
    });
  }
};