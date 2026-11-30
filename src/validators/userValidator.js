import { query } from "express-validator";

import {
  applyBioRules,
  applyFullNameRules,
  applyUsernameRules,
  applyWebsiteRules,
  stringField,
} from "./userRules.js";

// The edit form always sends the username. An account created before the
// rules may have one they do not allow: it is checked only if it changes,
// so the rest of the profile can still be edited (REVIEW M-11).
const isUsernameChanged = (username, { req }) =>
  username.trim() !== req.user.username;

export const updateProfileValidator = [
  applyUsernameRules(
    stringField("username", "Username")
      .optional()
      .if(isUsernameChanged),
  ),

  applyFullNameRules(
    stringField("fullName", "Full name").optional(),
  ),

  applyBioRules(stringField("bio", "Bio").optional()),

  applyWebsiteRules(
    stringField("website", "Website").optional(),
  ),
];

export const MAX_SEARCH_LENGTH = 50;

// Empty or missing q is allowed: the controller returns [] for it.
export const searchUsersValidator = [
  query("q")
    .optional()
    .isString()
    .withMessage("Search keyword must be a string")
    .bail()
    .trim()
    .isLength({ max: MAX_SEARCH_LENGTH })
    .withMessage(
      `Search keyword must be at most ${MAX_SEARCH_LENGTH} characters`,
    ),
];