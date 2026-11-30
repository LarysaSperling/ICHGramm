import { describe, expect, it } from "vitest";

import { api, createUser, login, PASSWORD } from "./helpers.js";

const expectLoggedInAs = (res, account) => {
  expect(res.status).toBe(200);
  expect(res.body._id).toBe(account.id);
};

const expectInvalidCredentials = (res) => {
  expect(res.status).toBe(401);
  expect(res.body).toEqual({ message: "Invalid credentials" });
};

describe("POST /auth/login", () => {
  it("accepts the username regardless of case", async () => {
    const account = await createUser({ username: "Anna.K" });

    expectLoggedInAs(await login("anna.k"), account);

    // The dot is not a regular expression wildcard.
    expectInvalidCredentials(await login("annaxk"));
  });

  it("accepts the email regardless of case and spaces", async () => {
    const account = await createUser({ email: "anna@example.com" });

    expectLoggedInAs(await login(" Anna@Example.com "), account);
  });

  it("finds an account stored with the old form of the email (M-32)", async () => {
    const gmail = await createUser({ email: "ab@gmail.com" });
    const yahoo = await createUser({ email: "anna@yahoo.com" });

    expectLoggedInAs(await login("a.b+test@gmail.com"), gmail);
    expectLoggedInAs(await login("A.B@googlemail.com"), gmail);
    expectLoggedInAs(await login("anna-maria@yahoo.com"), yahoo);
  });

  it("prefers the exact email over the old form (M-32)", async () => {
    const legacy = await createUser({
      email: "ab@gmail.com",
      password: "legacy-password",
    });
    const exact = await createUser({
      email: "a.b@gmail.com",
      password: "exact-password",
    });

    expectLoggedInAs(await login("a.b@gmail.com", "exact-password"), exact);
    expectLoggedInAs(await login("ab@gmail.com", "legacy-password"), legacy);
    expectInvalidCredentials(
      await login("a.b@gmail.com", "legacy-password"),
    );
  });

  it("rejects a wrong password", async () => {
    const { user } = await createUser();

    expectInvalidCredentials(await login(user.username, "wrong-password"));
    expectInvalidCredentials(await login(user.email, "wrong-password"));
  });

  it("answers the same for an unknown account", async () => {
    expectInvalidCredentials(await login("nobody"));
    expectInvalidCredentials(await login("nobody@example.com"));
  });

  it("rejects values that are not strings with 400", async () => {
    const { user } = await createUser();
    const notStrings = [["a"], 5, { $ne: "" }, true, null, undefined, ""];

    for (const value of notStrings) {
      const message = JSON.stringify(value);

      expect((await login(value)).status, message).toBe(400);

      const res = await api("post", "/auth/login").send({
        identifier: user.username,
        password: value,
      });

      expect(res.status, message).toBe(400);
    }

    expect((await login(user.username, PASSWORD)).status).toBe(200);
  });
});
