import { describe, expect, it } from "vitest";

import { sendEmail } from "../src/config/email.js";
import generateToken from "../src/config/jwt.js";
import { api, createUser, login, tokenIssuedAgo } from "./helpers.js";

const NEW_PASSWORD = "new-password";

const getProfile = (token) => api("get", "/users/profile", token);

const requestReset = (identifier) =>
  api("post", "/auth/reset-password").send({ identifier });

const getEmailedToken = () => {
  const { text } = sendEmail.mock.calls.at(-1)[0];
  const url = text.match(/https?:\/\/\S+/)[0];

  return new URL(url).searchParams.get("token");
};

const setPassword = (token, password = NEW_PASSWORD) =>
  api("post", `/auth/reset-password/${token}`).send({
    password,
    confirmPassword: password,
  });

describe("JWT", () => {
  it("rejects a request without a token", async () => {
    const res = await getProfile();

    expect([res.status, res.body.message]).toEqual([401, "Not authorized"]);
  });

  it("rejects a malformed token and the token of a deleted user", async () => {
    const account = await createUser();

    expect((await getProfile("not-a-jwt")).status).toBe(401);
    expect((await getProfile(`${account.token}x`)).status).toBe(401);

    await account.user.deleteOne();

    expect((await getProfile(generateToken(account.id))).status).toBe(401);
  });

  it("rejects an expired token", async () => {
    const { id } = await createUser();

    const res = await getProfile(tokenIssuedAgo(id, 120, "1m"));

    expect([res.status, res.body.message]).toEqual([401, "Session expired"]);
  });
});

describe("Password reset", () => {
  it("revokes the tokens issued before it (H-13)", async () => {
    const account = await createUser();

    // Whole seconds are compared, so the old token must be clearly older.
    const oldToken = tokenIssuedAgo(account.id, 60);

    expect((await getProfile(oldToken)).status).toBe(200);

    await requestReset(account.user.username);
    expect((await setPassword(getEmailedToken())).status).toBe(200);

    const res = await getProfile(oldToken);

    expect([res.status, res.body.message]).toEqual([401, "Session expired"]);

    expect((await login(account.user.username)).status).toBe(401);

    const newLogin = await login(account.user.username, NEW_PASSWORD);

    expect(newLogin.status).toBe(200);
    expect((await getProfile(newLogin.body.token)).status).toBe(200);
  });

  it("accepts a reset token only once, and 400 does not use it up", async () => {
    const { user } = await createUser();

    await requestReset(user.username);

    const token = getEmailedToken();

    expect((await setPassword(token, 1234567)).status).toBe(400);
    expect((await setPassword(token, "12345")).status).toBe(400);
    expect((await setPassword(token)).status).toBe(200);
    expect((await setPassword(token, "another-password")).status).toBe(400);

    expect((await login(user.username, NEW_PASSWORD)).status).toBe(200);
  });

  it("emails the stored address only, and answers the same for unknown ones", async () => {
    await createUser({ email: "ab@gmail.com" });

    const known = await requestReset("a.b+test@gmail.com");

    expect(known.status).toBe(200);
    expect(sendEmail).toHaveBeenCalledOnce();
    expect(sendEmail.mock.calls[0][0].to).toBe("ab@gmail.com");

    const unknown = await requestReset("nobody@example.com");

    expect(unknown.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(sendEmail).toHaveBeenCalledOnce();
  });
});
