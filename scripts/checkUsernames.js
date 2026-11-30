// Read-only check: which users have a username that the current rules no
// longer allow (REVIEW M-11 / L-19). They can still log in and edit the
// rest of their profile; the rules apply only when the username changes.
// Exception: a username with "@" cannot be used to log in any more (such
// users log in with their email).
//
// Usage (from the repo root, uses MONGO_URI from .env):
//   npm run check:usernames
//
// READ-ONLY: it only runs find. It does not import the Mongoose models on
// purpose (that could trigger index builds) and connects with autoIndex /
// autoCreate disabled. Nothing is written.
// PRIVACY: only usernames are loaded and printed - never emails.
//
// Exit code: 0 = nothing found, 2 = invalid usernames found, 1 = error.
import "dotenv/config";
import mongoose from "mongoose";

import { getUsernameError } from "../src/validators/userRules.js";

const MAX_PRINTED_LENGTH = 60;

const getReason = (username) =>
  typeof username === "string"
    ? getUsernameError(username)
    : "Username is missing or not a string";

// JSON.stringify makes spaces and control characters visible.
const printable = (username) => {
  if (typeof username !== "string") {
    return String(username);
  }

  return username.length > MAX_PRINTED_LENGTH
    ? `${JSON.stringify(username.slice(0, MAX_PRINTED_LENGTH))}... (${username.length} characters)`
    : JSON.stringify(username);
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
    .find({}, { projection: { _id: 0, username: 1 } })
    .sort({ username: 1 })
    .toArray();

  const invalid = users
    .map(({ username }) => ({ username, reason: getReason(username) }))
    .filter(({ reason }) => reason);

  console.log(`Users: ${users.length}`);
  console.log(`Invalid usernames: ${invalid.length}\n`);

  for (const { username, reason } of invalid) {
    console.log(`!!  ${printable(username)} - ${reason}`);
  }

  const withAt = invalid.filter(
    ({ username }) =>
      typeof username === "string" && username.includes("@"),
  ).length;

  console.log(
    invalid.length === 0
      ? "RESULT: all usernames follow the rules."
      : `\nRESULT: ${invalid.length} invalid username(s), ${withAt} of them with "@".`,
  );

  return invalid.length === 0 ? 0 : 2;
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
