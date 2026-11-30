// Read-only check: which users may have an email that was changed by the
// old normalization at registration (REVIEW M-32). Before M-32 register
// stored e.g. "a.b+tag@gmail.com" as "ab@gmail.com".
//
// Usage (from the repo root, uses MONGO_URI from .env):
//   npm run check:emails
//
// The original address cannot be restored, so "may have been changed" is
// an upper limit: "ivan@gmail.com" may be exactly what the user typed.
// Accounts created after the M-32 fix are never changed, but they are
// counted too: run the check before deploying the fix.
//
// READ-ONLY: it only runs find. It does not import the Mongoose models on
// purpose (that could trigger index builds) and connects with autoIndex /
// autoCreate disabled. Nothing is written.
// PRIVACY: only emails are loaded. They are printed masked
// (i***t@gmail.com), and only for the providers below.
//
// Exit code: 0 = nothing found, 2 = something to look at, 1 = error.
import "dotenv/config";
import mongoose from "mongoose";

import { getLegacyEmail, normalizeEmail } from "../src/utils/email.js";

const ICLOUD_DOMAINS = ["icloud.com", "me.com"];
const OTHER = "Other";

const getDomain = (email) => email.slice(email.lastIndexOf("@") + 1);

// Asks the old normalization itself what it does with a domain, so the
// list of domains is not repeated here.
const getProvider = (email) => {
  const domain = getDomain(email);

  if (getLegacyEmail(`a.b@${domain}`) === "ab@gmail.com") {
    return "Gmail";
  }

  if (getLegacyEmail(`a@${domain}`) === "a@yandex.ru") {
    return "Yandex";
  }

  if (getLegacyEmail(`a-b@${domain}`) === `a@${domain}`) {
    return "Yahoo";
  }

  if (getLegacyEmail(`a+b@${domain}`) === `a@${domain}`) {
    return ICLOUD_DOMAINS.includes(domain) ? "iCloud" : "Outlook";
  }

  return OTHER;
};

const mask = (email) => {
  if (getProvider(email) === OTHER) {
    return "***@(other domain)";
  }

  const local = email.slice(0, email.lastIndexOf("@"));
  const masked =
    local.length > 2 ? `${local[0]}***${local.at(-1)}` : "***";

  return `${masked}@${getDomain(email)}`;
};

const main = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is not set");
  }

  await mongoose.connect(process.env.MONGO_URI, {
    autoIndex: false,
    autoCreate: false,
  });

  const db = mongoose.connection.db;
  console.log(`Database: ${db.databaseName} (read-only check)\n`);

  const users = await db
    .collection("users")
    .find({}, { projection: { _id: 0, email: 1 } })
    .sort({ email: 1 })
    .toArray();

  const isUsable = ({ email }) =>
    typeof email === "string" &&
    email.includes("@") &&
    email === normalizeEmail(email);

  const emails = users.filter(isUsable).map(({ email }) => email);
  const unusable = users.length - emails.length;

  console.log(`Users: ${users.length}\n`);

  let maybeChangedTotal = 0;

  for (const provider of ["Gmail", "Outlook", "iCloud", "Yahoo", "Yandex"]) {
    const own = emails.filter((email) => getProvider(email) === provider);

    // The old normalization would have changed these, so they were
    // stored as they were typed.
    const maybeChanged = own.filter(
      (email) => getLegacyEmail(email) === email,
    );

    maybeChangedTotal += maybeChanged.length;

    console.log(
      `${provider}: ${own.length} (stored as typed: ${own.length - maybeChanged.length}, may have been changed: ${maybeChanged.length})`,
    );

    for (const email of maybeChanged) {
      console.log(`  ?  ${mask(email)}`);
    }
  }

  const groups = new Map();

  for (const email of emails) {
    const key = getLegacyEmail(email) || email;
    groups.set(key, [...(groups.get(key) || []), email]);
  }

  const sharedGroups = [...groups.values()].filter(
    (group) => group.length > 1,
  );

  console.log(
    `\nDifferent accounts with the same old form of the email: ${sharedGroups.length} group(s)`,
  );

  for (const group of sharedGroups) {
    console.log(`  !!  ${group.map(mask).join(", ")}`);
  }

  console.log(
    `Missing emails, or with spaces / capital letters (login cannot find them): ${unusable}`,
  );

  const isClean =
    maybeChangedTotal === 0 &&
    sharedGroups.length === 0 &&
    unusable === 0;

  console.log(
    isClean
      ? "\nRESULT: nothing found."
      : `\nRESULT: ${maybeChangedTotal} email(s) may have been changed, ${sharedGroups.length} group(s), ${unusable} unusable.`,
  );

  return isClean ? 0 : 2;
};

main()
  .then(async (code) => {
    await mongoose.disconnect();
    process.exit(code);
  })
  .catch(async (error) => {
    console.error("Check failed:", error.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
