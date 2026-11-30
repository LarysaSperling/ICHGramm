import { describe, expect, it } from "vitest";

import User from "../src/models/User.js";
import { api, createUser } from "./helpers.js";

const updateProfile = (account, fields) =>
  api("put", "/users/profile", account.token).send(fields);

describe("PUT /users/profile (M-11)", () => {
  it("rejects invalid fields with 400 and changes nothing", async () => {
    const account = await createUser({ bio: "Old bio" });

    const invalid = [
      { username: "ab" },
      { username: "a".repeat(31) },
      { username: "anna@example.com" },
      { username: ["anna"] },
      { fullName: "A" },
      { bio: "x".repeat(151) },
      { bio: 5 },
      { website: "javascript:alert(1)" },
      { website: "not a url" },
    ];

    for (const fields of invalid) {
      const res = await updateProfile(account, fields);

      expect(res.status, JSON.stringify(fields)).toBe(400);
    }

    expect(await User.findById(account.id)).toMatchObject({
      username: account.user.username,
      bio: "Old bio",
      website: "",
    });
  });

  it("rejects a taken username regardless of case with 409", async () => {
    const account = await createUser();
    await createUser({ username: "Taken.Name" });

    const res = await updateProfile(account, { username: "taken.name" });

    expect(res.status).toBe(409);
  });

  it("saves valid fields, but never the email or the password", async () => {
    const account = await createUser({ email: "old@example.com" });

    const res = await updateProfile(account, {
      username: "new.name",
      fullName: " New Name ",
      bio: "Hello",
      website: "example.com",
      email: "new@example.com",
      password: "new-password",
    });

    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty("password");

    const saved = await User.findById(account.id);

    expect(saved).toMatchObject({
      username: "new.name",
      fullName: "New Name",
      bio: "Hello",
      website: "https://example.com",
      email: "old@example.com",
      password: account.user.password,
    });
  });
});
