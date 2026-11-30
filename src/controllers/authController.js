import bcrypt from "bcrypt";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";

import User from "../models/User.js";
import generateToken from "../config/jwt.js";
import { sendEmail } from "../config/email.js";
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  getEmailCandidates,
  normalizeEmail,
} from "../utils/email.js";
import escapeRegExp from "../utils/escapeRegExp.js";

// Accounts created before REVIEW M-32 may be stored with a shortened
// email ("a.b@gmail.com" as "ab@gmail.com"), so the old form is searched
// too. An exact match always wins: the two can be different accounts.
const findUserByEmail = async (email) => {
  const users = await User.find({
    email: { $in: getEmailCandidates(email) },
  });

  const exactEmail = normalizeEmail(email);

  return (
    users.find((user) => user.email === exactEmail) ||
    users[0] ||
    null
  );
};

// An identifier with "@" is an email, anything else is a username: never
// both at once (REVIEW L-19). With $or, a user whose username was equal
// to someone else's email was found instead of the owner of the email,
// who could then neither log in nor reset the password.
const findUserByIdentifier = (identifier) =>
  identifier.includes("@")
    ? findUserByEmail(identifier)
    : User.findOne({
        username: {
          $regex: new RegExp(
            `^${escapeRegExp(identifier)}$`,
            "i",
          ),
        },
      });

const register = asyncHandler(async (req, res) => {
  const {
    username,
    fullName,
    email,
    password,
  } = req.body;

  const normalizedEmail = normalizeEmail(email);

  const normalizedUsername =
    username.trim();

  // The old form counts as taken too (REVIEW M-32): the address may
  // belong to an account stored in that form, and its owner would then
  // end up in the new account instead of their own.
  const userExists = await User.findOne({
    $or: [
      {
        email: { $in: getEmailCandidates(email) },
      },
      {
        username: {
          $regex: new RegExp(
            `^${escapeRegExp(
              normalizedUsername,
            )}$`,
            "i",
          ),
        },
      },
    ],
  });

  if (userExists) {
    throw new ApiError(
      400,
      "User already exists",
    );
  }

  const hashedPassword = await bcrypt.hash(
    password,
    10,
  );

  const user = await User.create({
    username: normalizedUsername,
    fullName: fullName.trim(),
    email: normalizedEmail,
    password: hashedPassword,
  });

  if (!user) {
    throw new ApiError(
      500,
      "Failed to create user",
    );
  }

  res.status(201).json({
    _id: user._id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    avatar: user.avatar || "",
    token: generateToken(user._id),
  });
});

const login = asyncHandler(async (req, res) => {
  const { identifier, password } = req.body;

  const normalizedIdentifier =
    identifier.trim();

  const user = await findUserByIdentifier(
    normalizedIdentifier,
  );

  if (!user) {
    throw new ApiError(
      401,
      "Invalid credentials",
    );
  }

  const isPasswordCorrect =
    await bcrypt.compare(
      password,
      user.password,
    );

  if (!isPasswordCorrect) {
    throw new ApiError(
      401,
      "Invalid credentials",
    );
  }

  res.json({
    _id: user._id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    avatar: user.avatar || "",
    token: generateToken(user._id),
  });
});

const requestPasswordReset = asyncHandler(
  async (req, res) => {
    // Checked and trimmed by requestPasswordResetValidator.
    const { identifier } = req.body;

    const user =
      await findUserByIdentifier(identifier);

    const publicMessage =
      "If an account with these details exists, a password reset link has been sent.";

    if (!user) {
      return res.status(200).json({
        message: publicMessage,
      });
    }

    const resetToken = jwt.sign(
      {
        userId: user._id.toString(),
        purpose: "password-reset",
      },
      process.env.RESET_TOKEN_SECRET,
      {
        expiresIn:
          process.env
            .RESET_TOKEN_EXPIRES_IN ||
          "15m",
      },
    );

    const resetTokenHash = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    user.resetPasswordToken =
      resetTokenHash;

    user.resetPasswordExpires = new Date(
      Date.now() + 15 * 60 * 1000,
    );

    await user.save();

    const resetUrl =
      `${process.env.CLIENT_URL}/new-password?token=` +
      encodeURIComponent(resetToken);

    try {
      await sendEmail({
        to: user.email,
        subject:
          "Reset your ICHGramm password",
        text: [
          `Hello ${user.fullName},`,
          "",
          "We received a request to reset your ICHGramm password.",
          `Open this link to choose a new password: ${resetUrl}`,
          "",
          "This link expires in 15 minutes.",
          "If you did not request this change, ignore this email.",
        ].join("\n"),
        html: `
          <div
            style="
              max-width: 560px;
              margin: 0 auto;
              padding: 24px;
              font-family: Arial, sans-serif;
              line-height: 1.6;
              color: #262626;
            "
          >
            <h2
              style="
                margin: 0 0 20px;
                text-align: center;
              "
            >
              Reset your ICHGramm password
            </h2>

            <p>Hello ${user.fullName},</p>

            <p>
              We received a request to reset your
              ICHGramm password.
            </p>

            <p>
              Click the button below to choose a new
              password:
            </p>

            <p style="margin: 24px 0;">
              <a
                href="${resetUrl}"
                style="
                  display: inline-block;
                  padding: 12px 20px;
                  border-radius: 8px;
                  background: #0095f6;
                  color: #ffffff;
                  text-decoration: none;
                  font-weight: 700;
                "
              >
                Choose a new password
              </a>
            </p>

            <p>
              This link expires in 15 minutes.
            </p>

            <p>
              If you did not request this change,
              you can ignore this email.
            </p>
          </div>
        `,
      });

      return res.status(200).json({
        message: publicMessage,
      });
    } catch (error) {
      user.resetPasswordToken = null;
      user.resetPasswordExpires = null;

      await user.save();

      console.error(
        "Password reset email error:",
        error,
      );

      throw new ApiError(
        500,
        "Failed to send password reset email",
      );
    }
  },
);

const resetPassword = asyncHandler(
  async (req, res) => {
    const { token } = req.params;

    // Both are non-empty strings (resetPasswordValidator).
    const {
      password,
      confirmPassword,
    } = req.body;

    if (!token) {
      throw new ApiError(
        400,
        "Reset token is required",
      );
    }

    if (password.length < 6) {
      throw new ApiError(
        400,
        "Password must contain at least 6 characters",
      );
    }

    if (password !== confirmPassword) {
      throw new ApiError(
        400,
        "Passwords do not match",
      );
    }

    let decodedToken;

    try {
      decodedToken = jwt.verify(
        token,
        process.env.RESET_TOKEN_SECRET,
      );
    } catch {
      throw new ApiError(
        400,
        "Reset link is invalid or has expired",
      );
    }

    if (
      decodedToken.purpose !==
      "password-reset"
    ) {
      throw new ApiError(
        400,
        "Invalid reset token",
      );
    }

    const resetTokenHash = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    const user = await User.findOne({
      _id: decodedToken.userId,
      resetPasswordToken:
        resetTokenHash,
      resetPasswordExpires: {
        $gt: new Date(),
      },
    }).select(
      "+resetPasswordToken +resetPasswordExpires",
    );

    if (!user) {
      throw new ApiError(
        400,
        "Reset link is invalid or has expired",
      );
    }

    user.password = await bcrypt.hash(
      password,
      10,
    );

    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;

    // Every JWT issued before now stops working (REVIEW H-13).
    user.passwordChangedAt = new Date();

    await user.save();

    // Sockets are authenticated only on connect: close the ones that
    // are already open with an old token (all tabs of this user are in
    // the room named after the user id). The client logs out on
    // "sessionExpired".
    const userRoom = user._id.toString();

    req.io?.to(userRoom).emit("sessionExpired");
    req.io?.in(userRoom).disconnectSockets(true);

    res.status(200).json({
      message:
        "Password has been reset successfully. You can now log in.",
    });
  },
);

export {
  register,
  login,
  requestPasswordReset,
  resetPassword,
};