import { body } from "express-validator";

import {
  applyFullNameRules,
  applyUsernameRules,
  stringField,
} from "./userRules.js";

export const registerValidator = [
  applyUsernameRules(stringField("username", "Username")),

  applyFullNameRules(stringField("fullName", "Full name")),

  // No normalizeEmail() here: it changes the address (REVIEW M-32).
  stringField("email", "Email")
    .trim()
    .isEmail()
    .withMessage("Invalid email address"),

  stringField("password", "Password")
    .isLength({
      min: 6,
    })
    .withMessage(
      "Password must be at least 6 characters",
    ),
];

// isString() first: an array or a number would otherwise reach .trim()
// / bcrypt in the controller and end as a 500.
export const loginValidator = [
  body("identifier")
    .isString()
    .withMessage(
      "Username or email is required",
    )
    .bail()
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
    .isString()
    .withMessage("Password is required")
    .bail()
    .notEmpty()
    .withMessage("Password is required"),
];

export const requestPasswordResetValidator = [
  body("identifier")
    .isString()
    .withMessage(
      "Email or username is required",
    )
    .bail()
    .trim()
    .notEmpty()
    .withMessage(
      "Email or username is required",
    )
    .isLength({
      max: 254,
    })
    .withMessage(
      "Email or username is too long",
    ),
];

// Length and equality are checked in the controller.
export const resetPasswordValidator = [
  body(["password", "confirmPassword"])
    .isString()
    .withMessage(
      "Password and password confirmation are required",
    )
    .bail()
    .notEmpty()
    .withMessage(
      "Password and password confirmation are required",
    ),
];