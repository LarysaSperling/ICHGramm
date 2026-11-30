import validator from "validator";

// The only normalization of emails: register, login and password reset
// must use the same one (REVIEW M-32). Dots and "+tag" are kept.
export const normalizeEmail = (email) =>
  email.trim().toLowerCase();

// The form in which register stored emails before M-32: validator's
// normalizeEmail() with the default options. It removes dots and "+tag"
// for Gmail, "+tag" for Outlook / iCloud, the part after the last "-"
// for Yahoo, and changes the domain for googlemail.com and Yandex.
// Returns null if nothing is left of the address ("+tag@gmail.com").
// Only for finding accounts created back then - never store this form.
export const getLegacyEmail = (email) =>
  validator.normalizeEmail(normalizeEmail(email)) || null;

// Stored emails an address may belong to: the exact one first, then the
// legacy form.
export const getEmailCandidates = (email) => [
  ...new Set(
    [normalizeEmail(email), getLegacyEmail(email)].filter(
      Boolean,
    ),
  ),
];
