import assert from "node:assert/strict";
import { test } from "node:test";
import { netlifyRedirects } from "./netlify-redirects.mjs";

test("the forced backend proxy precedes the SPA fallback", () => {
  assert.equal(netlifyRedirects("https://api.example.com/"),
    "/api/* https://api.example.com/api/:splat 200!\n/* /index.html 200\n");
});

test("static deployments keep the SPA route and reject malformed API origins", () => {
  assert.equal(netlifyRedirects(), "/* /index.html 200\n");
  for (const origin of ["http://api.example.com", "https://user@api.example.com",
    "https://api.example.com/path", "https://api.example.com/?query=1",
    "https://api.example.com/\n/api/* https://other.example.com"]) {
    assert.throws(() => netlifyRedirects(origin), /OPSFORGE_API_ORIGIN/);
  }
});
