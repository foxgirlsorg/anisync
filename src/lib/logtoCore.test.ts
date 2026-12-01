import { test } from "node:test";
import assert from "node:assert/strict";
import {
  basicAuthHeader,
  buildAuthorizationUrl,
  chooseTokenAuthMethod,
  createOidcNonce,
  createPkceVerifier,
  identityFromClaims,
  isSilentLoginError,
  logtoEmailMatchAction,
  matchUsersByEmail,
  normalizeEmail,
  normalizeLogtoEndpoint,
  parseDiscovery,
  pkceChallenge,
  shouldTrySilentLogin,
} from "@/lib/logtoCore";

// --- email matching ------------------------------------------------------------

test("normalizeEmail trims and lowercases, and maps blank to null", () => {
  assert.equal(normalizeEmail("  Anna@Example.COM "), "anna@example.com");
  assert.equal(normalizeEmail("bob@x.io"), "bob@x.io");
  assert.equal(normalizeEmail("   "), null);
  assert.equal(normalizeEmail(""), null);
  assert.equal(normalizeEmail(null), null);
  assert.equal(normalizeEmail(undefined), null);
});

test("matchUsersByEmail finds stored emails regardless of case and padding", () => {
  const users = [
    { id: "u1", email: "Anna@Example.com" },
    { id: "u2", email: " other@example.com " },
    { id: "u3", email: null },
  ];
  assert.deepEqual(matchUsersByEmail(users, "anna@EXAMPLE.com"), ["u1"]);
  assert.deepEqual(matchUsersByEmail(users, "  OTHER@example.com"), ["u2"]);
  assert.deepEqual(matchUsersByEmail(users, "nobody@example.com"), []);
});

test("logtoEmailMatchAction links only when trusted and exactly one account matches", () => {
  assert.equal(logtoEmailMatchAction({ trustEmail: false, matchCount: 1 }), "none");
  assert.equal(logtoEmailMatchAction({ trustEmail: false, matchCount: 2 }), "none");
  assert.equal(logtoEmailMatchAction({ trustEmail: true, matchCount: 0 }), "none");
  assert.equal(logtoEmailMatchAction({ trustEmail: true, matchCount: 1 }), "link");
  assert.equal(logtoEmailMatchAction({ trustEmail: true, matchCount: 2 }), "conflict");
});

test("matchUsersByEmail returns every match so the caller can refuse ambiguous ones", () => {
  const users = [
    { id: "a", email: "dup@example.com" },
    { id: "b", email: "DUP@example.com" },
  ];
  assert.deepEqual(matchUsersByEmail(users, "Dup@Example.com"), ["a", "b"]);
});

test("matchUsersByEmail handles non-ASCII addresses (SQLite LOWER would miss these)", () => {
  const users = [{ id: "u1", email: "Иван@Пример.рф" }];
  assert.deepEqual(matchUsersByEmail(users, "иван@пример.РФ"), ["u1"]);
});

test("matchUsersByEmail returns nothing for a blank email", () => {
  assert.deepEqual(matchUsersByEmail([{ id: "u1", email: "" }], "   "), []);
});

// --- claims -> identity ------------------------------------------------------------

test("identityFromClaims uses sub as the stable id and keeps the email as provided", () => {
  const id = identityFromClaims({ sub: "abc123", email: " Anna@Example.com ", email_verified: false });
  assert.equal(id.sub, "abc123");
  assert.equal(id.email, "Anna@Example.com");
});

test("identityFromClaims does not require email_verified", () => {
  const id = identityFromClaims({ sub: "s", email: "a@b.c" });
  assert.equal(id.email, "a@b.c");
});

test("identityFromClaims prefers name, then username, then preferred_username, then the email local part", () => {
  assert.equal(identityFromClaims({ sub: "s", name: "Anna K", username: "ak", preferred_username: "anna" }).displayName, "Anna K");
  assert.equal(identityFromClaims({ sub: "s", name: "  ", username: "ak", preferred_username: "anna" }).displayName, "ak");
  assert.equal(identityFromClaims({ sub: "s", preferred_username: "anna", email: "x@y.z" }).displayName, "anna");
  assert.equal(identityFromClaims({ sub: "s", email: "dana.l@example.com" }).displayName, "dana.l");
  assert.equal(identityFromClaims({ sub: "s" }).displayName, null);
});

test("identityFromClaims rejects claims without a usable sub", () => {
  assert.throws(() => identityFromClaims({ email: "a@b.c" }));
  assert.throws(() => identityFromClaims({ sub: "" }));
  assert.throws(() => identityFromClaims({ sub: 42 }));
});

test("identityFromClaims turns blank or non-string email into null", () => {
  assert.equal(identityFromClaims({ sub: "s", email: "  " }).email, null);
  assert.equal(identityFromClaims({ sub: "s", email: 7 }).email, null);
});

// --- silent login decision ---------------------------------------------------------

const base = {
  configured: true,
  silentEnabled: true,
  loggedIn: false,
  triedCookie: false,
  hasError: false,
  loggedOutParam: false,
};

test("shouldTrySilentLogin runs for a fresh anonymous visit", () => {
  assert.equal(shouldTrySilentLogin(base), true);
});

test("shouldTrySilentLogin is off when Logto is not configured or silent login is disabled", () => {
  assert.equal(shouldTrySilentLogin({ ...base, configured: false }), false);
  assert.equal(shouldTrySilentLogin({ ...base, silentEnabled: false }), false);
});

test("shouldTrySilentLogin never runs for a signed-in user", () => {
  assert.equal(shouldTrySilentLogin({ ...base, loggedIn: true }), false);
});

test("shouldTrySilentLogin never repeats once the browser has tried (no redirect loop)", () => {
  assert.equal(shouldTrySilentLogin({ ...base, triedCookie: true }), false);
});

test("shouldTrySilentLogin stays off while an error or silent-failed marker is in the URL", () => {
  assert.equal(shouldTrySilentLogin({ ...base, hasError: true }), false);
});

test("shouldTrySilentLogin stays off after an explicit logout", () => {
  assert.equal(shouldTrySilentLogin({ ...base, loggedOutParam: true }), false);
});

test("isSilentLoginError recognises the four prompt=none failure codes only", () => {
  for (const code of ["login_required", "consent_required", "interaction_required", "account_selection_required"]) {
    assert.equal(isSilentLoginError(code), true, code);
  }
  assert.equal(isSilentLoginError("access_denied"), false);
  assert.equal(isSilentLoginError(""), false);
  assert.equal(isSilentLoginError(null), false);
  assert.equal(isSilentLoginError(undefined), false);
});

// --- PKCE and authorize URL ------------------------------------------------------------

test("pkceChallenge matches the RFC 7636 appendix B example", () => {
  assert.equal(
    pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
  );
});

test("createPkceVerifier yields a 43-character unreserved string and is unique per call", () => {
  const a = createPkceVerifier();
  const b = createPkceVerifier();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, b);
});

test("createOidcNonce is random and URL-safe", () => {
  const n = createOidcNonce();
  assert.match(n, /^[A-Za-z0-9_-]+$/);
  assert.notEqual(n, createOidcNonce());
});

test("buildAuthorizationUrl sends PKCE S256, openid scopes and the nonce", () => {
  const url = new URL(
    buildAuthorizationUrl({
      authorizationEndpoint: "https://t.logto.app/oidc/auth",
      clientId: "app1",
      redirectUri: "https://anisync.example/api/connections/LOGTO/callback",
      state: "st",
      nonce: "no",
      codeChallenge: "ch",
    })
  );
  assert.equal(url.searchParams.get("scope"), "openid profile email");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("code_challenge"), "ch");
  assert.equal(url.searchParams.get("nonce"), "no");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.has("prompt"), false);
});

test("buildAuthorizationUrl adds prompt=none only for the silent check", () => {
  const url = new URL(
    buildAuthorizationUrl({
      authorizationEndpoint: "https://t.logto.app/oidc/auth",
      clientId: "app1",
      redirectUri: "https://a/cb",
      state: "s",
      nonce: "n",
      codeChallenge: "c",
      prompt: "none",
    })
  );
  assert.equal(url.searchParams.get("prompt"), "none");
});

// --- token endpoint auth and discovery ---------------------------------------------

test("chooseTokenAuthMethod prefers basic, falls back to post, defaults to basic", () => {
  assert.equal(chooseTokenAuthMethod(undefined), "client_secret_basic");
  assert.equal(chooseTokenAuthMethod([]), "client_secret_basic");
  assert.equal(chooseTokenAuthMethod(["client_secret_post", "client_secret_basic"]), "client_secret_basic");
  assert.equal(chooseTokenAuthMethod(["client_secret_post"]), "client_secret_post");
  assert.equal(chooseTokenAuthMethod(["none"]), "client_secret_basic");
});

test("basicAuthHeader form-encodes id and secret before base64", () => {
  const header = basicAuthHeader("app:1", "s3cr/et");
  assert.equal(header, `Basic ${Buffer.from("app%3A1:s3cr%2Fet").toString("base64")}`);
});

test("parseDiscovery accepts a complete document and rejects a missing endpoint", () => {
  const ok = parseDiscovery({
    issuer: "https://t.logto.app/oidc",
    authorization_endpoint: "https://t.logto.app/oidc/auth",
    token_endpoint: "https://t.logto.app/oidc/token",
    jwks_uri: "https://t.logto.app/oidc/jwks",
    userinfo_endpoint: "https://t.logto.app/oidc/me",
    token_endpoint_auth_methods_supported: ["client_secret_basic", 5],
  });
  assert.equal(ok.issuer, "https://t.logto.app/oidc");
  assert.deepEqual(ok.token_endpoint_auth_methods_supported, ["client_secret_basic"]);
  assert.throws(() => parseDiscovery({ issuer: "x", authorization_endpoint: "y", token_endpoint: "z" }));
  assert.throws(() => parseDiscovery(null));
});

test("normalizeLogtoEndpoint accepts https, strips trailing slashes, allows localhost http only", () => {
  assert.equal(normalizeLogtoEndpoint(" https://t.logto.app/ "), "https://t.logto.app");
  assert.equal(normalizeLogtoEndpoint("http://localhost:3001"), "http://localhost:3001");
  assert.equal(normalizeLogtoEndpoint("http://127.0.0.1:9/"), "http://127.0.0.1:9");
  assert.equal(normalizeLogtoEndpoint("http://t.logto.app"), null);
  assert.equal(normalizeLogtoEndpoint("https://t.logto.app?x=1"), null);
  assert.equal(normalizeLogtoEndpoint("not a url"), null);
  assert.equal(normalizeLogtoEndpoint(""), null);
});
