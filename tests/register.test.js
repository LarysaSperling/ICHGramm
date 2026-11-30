import bcrypt from "bcrypt";
import { describe, expect, it } from "vitest";

import User from "../src/models/User.js";
import { api, createUser, PASSWORD } from "./helpers.js";

const VALID = {
  username: "anna.k",
  fullName: "Anna K",
  email: "anna@example.com",
  password: PASSWORD,
};

const register = (fields = {}) =>
  api("post", "/auth/register").send({ ...VALID, ...fields });

describe("POST /auth/register", () => {
  it("creates the account, hashes the password and does not return it", async () => {
    const res = await register();

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      username: "anna.k",
      email: "anna@example.com",
    });
    expect(res.body).not.toHaveProperty("password");

    const user = await User.findOne({ username: "anna.k" });

    expect(user.password).not.toBe(PASSWORD);
    expect(await bcrypt.compare(PASSWORD, user.password)).toBe(true);

    const profile = await api("get", "/users/profile", res.body.token);

    expect(profile.status).toBe(200);
    expect(profile.body).not.toHaveProperty("password");
  });

  it("stores the email as typed: only trim and lowercase (M-32)", async () => {
    const res = await register({ email: " A.B+Test@Gmail.com " });

    expect(res.status).toBe(201);
    expect((await User.findOne()).email).toBe("a.b+test@gmail.com");
  });

  it("rejects invalid fields with 400", async () => {
    const invalid = [
      { username: "ab" },
      { username: "anna@example.com" },
      { username: ["anna"] },
      { fullName: "A" },
      { email: "not-an-email" },
      { email: ["anna@example.com"] },
      { password: "12345" },
      { password: 1234567 },
    ];

    for (const fields of invalid) {
      const res = await register(fields);

      expect(res.status, JSON.stringify(fields)).toBe(400);
    }

    expect(await User.countDocuments()).toBe(0);
  });

  it("rejects a taken email: other case, or stored in the old form (M-32)", async () => {
    await createUser({ email: "ab@gmail.com" });

    for (const email of [
      "ab@gmail.com",
      "AB@Gmail.com",
      "a.b@gmail.com",
      "ab+x@googlemail.com",
    ]) {
      const res = await register({ email });

      expect([res.status, res.body.message], email).toEqual([
        400,
        "User already exists",
      ]);
    }

    expect(await User.countDocuments()).toBe(1);
  });

  it("rejects a taken username regardless of case", async () => {
    await createUser({ username: "Anna.K" });

    const res = await register();

    expect(res.status).toBe(400);
    expect(await User.countDocuments()).toBe(1);
  });
});
