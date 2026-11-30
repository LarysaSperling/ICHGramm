import { body } from "express-validator";

// Rules shared by register and PUT /users/profile (REVIEW M-11), so a
// value that cannot be registered cannot be set later either.

const USERNAME_MIN_LENGTH = 3;
const USERNAME_MAX_LENGTH = 30;

// No "@" on purpose: a username must never look like an email, because
// login accepts both (REVIEW L-19).
const USERNAME_PATTERN = /^[a-zA-Z0-9._]+$/;

const FULL_NAME_MIN_LENGTH = 2;
const FULL_NAME_MAX_LENGTH = 100;

// Same limit as the textarea in client EditProfile.
const BIO_MAX_LENGTH = 150;

const WEBSITE_MAX_LENGTH = 200;

const USERNAME_LENGTH_MESSAGE = `Username must be between ${USERNAME_MIN_LENGTH} and ${USERNAME_MAX_LENGTH} characters`;
const USERNAME_PATTERN_MESSAGE =
  "Username can only contain letters (a-z), numbers, dots and underscores";

// Returns the reason why the username is not allowed, or null.
// Also used by scripts/checkUsernames.js.
export const getUsernameError = (username) => {
  if (
    username.length < USERNAME_MIN_LENGTH ||
    username.length > USERNAME_MAX_LENGTH
  ) {
    return USERNAME_LENGTH_MESSAGE;
  }

  if (!USERNAME_PATTERN.test(username)) {
    return USERNAME_PATTERN_MESSAGE;
  }

  return null;
};

// isString() looks at the whole value. Most other validators run on
// every element of an array, so ["abc"] would pass them and break
// .trim() in the controller.
export const stringField = (field, label) =>
  body(field)
    .isString()
    .withMessage(`${label} must be a string`)
    .bail();

export const applyUsernameRules = (chain) =>
  chain
    .trim()
    .notEmpty()
    .withMessage("Username cannot be empty")
    .bail()
    .custom((username) => {
      const error = getUsernameError(username);

      if (error) {
        throw new Error(error);
      }

      return true;
    });

export const applyFullNameRules = (chain) =>
  chain
    .trim()
    .notEmpty()
    .withMessage("Full name cannot be empty")
    .bail()
    .isLength({
      min: FULL_NAME_MIN_LENGTH,
      max: FULL_NAME_MAX_LENGTH,
    })
    .withMessage(
      `Full name must be between ${FULL_NAME_MIN_LENGTH} and ${FULL_NAME_MAX_LENGTH} characters`,
    );

// Browsers send line breaks in multipart forms as \r\n, while the
// textarea counts them as one character.
const normalizeLineBreaks = (value) =>
  value.replace(/\r\n?/g, "\n");

export const applyBioRules = (chain) =>
  chain
    .customSanitizer(normalizeLineBreaks)
    .trim()
    .isLength({ max: BIO_MAX_LENGTH })
    .withMessage(
      `Bio must be at most ${BIO_MAX_LENGTH} characters`,
    );

// "example.com" -> "https://example.com". Anything without "scheme://"
// gets https://, so "javascript:alert(1)" becomes an invalid URL and is
// rejected below.
const addUrlScheme = (value) =>
  !value || /^[a-z][a-z\d+.-]*:\/\//i.test(value)
    ? value
    : `https://${value}`;

// An empty website is allowed: that is how it is removed.
export const applyWebsiteRules = (chain) =>
  chain
    .trim()
    .customSanitizer(addUrlScheme)
    .if((value) => value !== "")
    .isLength({ max: WEBSITE_MAX_LENGTH })
    .withMessage(
      `Website must be at most ${WEBSITE_MAX_LENGTH} characters`,
    )
    .bail()
    .isURL({
      protocols: ["http", "https"],
      require_protocol: true,
      disallow_auth: true,
    })
    .withMessage("Website must be a valid http(s) URL");
