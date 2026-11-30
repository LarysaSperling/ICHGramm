import { body } from "express-validator";

import {
  applyFullNameRules,
  applyUsernameRules,
  stringField,
} from "./userRules.js";

export const registerValidator = [
  applyUsernameRules(stringField("username", "Username")),

  applyFullNameRules(stringField("fullName", "Full name")),

  stringField("email", "Email")
    .trim()
    .isEmail()
    .withMessage("Invalid email address")
    .normalizeEmail(),

  stringField("password", "Password")
    .isLength({
      min: 6,
    })
    .withMessage(
      "Password must be at least 6 characters",
    ),
];

export const loginValidator = [
  body("identifier")
    .trim()
    .notEmpty()
    .withMessage(
      "Username or email is required",
    )
    .isLength({
      max: 254,
    })
    .withMessage(
      "Username or email is too long",
    ),

  body("password")
    .notEmpty()
    .withMessage("Password is required"),
];