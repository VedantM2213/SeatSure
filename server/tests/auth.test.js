import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import app from "../app.js";
import { api, resetData, startServer, stopServer } from "./helpers.js";

let server;
let baseUrl;

before(async () => {
  ({ server, baseUrl } = await startServer(app));
  await resetData();
});

after(async () => {
  await stopServer(server);
});

describe("Sign up and log in", () => {
  const user = { name: "Asha Rao", email: "asha@example.com", password: "a-good-password" };

  it("creates an account without sending back the password", async () => {
    const res = await api(baseUrl, "POST", "/api/auth/signup", { body: user });

    assert.equal(res.status, 201);
    assert.equal(res.body.email, user.email);
    assert.equal(res.body.password, undefined);
    assert.equal(res.body.password_hash, undefined);
  });

  it("refuses a second account with the same email", async () => {
    const res = await api(baseUrl, "POST", "/api/auth/signup", { body: user });
    assert.equal(res.status, 409);
  });

  it("refuses a short password", async () => {
    const res = await api(baseUrl, "POST", "/api/auth/signup", {
      body: { name: "Short", email: "short@example.com", password: "123" },
    });
    assert.equal(res.status, 400);
  });

  it("logs in with the right password and returns a token", async () => {
    const res = await api(baseUrl, "POST", "/api/auth/login", {
      body: { email: user.email, password: user.password },
    });

    assert.equal(res.status, 200);
    assert.ok(res.body.token, "expected a token");
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const wrongPassword = await api(baseUrl, "POST", "/api/auth/login", {
      body: { email: user.email, password: "wrong-password" },
    });
    const unknownEmail = await api(baseUrl, "POST", "/api/auth/login", {
      body: { email: "nobody@example.com", password: "wrong-password" },
    });

    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.equal(wrongPassword.body.error, unknownEmail.body.error);
  });

  it("blocks protected routes without a valid token", async () => {
    const noToken = await api(baseUrl, "GET", "/api/auth/me");
    const badToken = await api(baseUrl, "GET", "/api/auth/me", { token: "not-a-real-token" });

    assert.equal(noToken.status, 401);
    assert.equal(badToken.status, 401);
  });
});