import assert from "node:assert/strict";
import { test } from "node:test";
import { createStaticDemoFetch } from "./static-demo-api";

const base = "/api/opsforge";
const statePath = base + "/demo/state?environment=production";

test("a static host serves a complete incident lifecycle in memory", async () => {
  let calls = 0;
  const request = createStaticDemoFetch(async () => {
    calls++;
    return new Response("<html>Not found</html>", { status: 404 });
  });
  const post = (path: string, body?: object) =>
    request(base + path, { method: "POST", body: JSON.stringify(body) });

  const initial = await (await request(statePath)).json();
  assert.ok(initial.services.length > 0);
  assert.equal(initial.incidents.length, 0);
  const failure = { environment: "production", failureType: "container-crash" };
  const injected = await post("/demo/failures", failure);
  assert.equal(injected.status, 201);
  const [incident] = (await injected.json()).incidents;
  assert.equal((await post("/demo/failures", failure)).status, 409);
  const staging = await (await request(base + "/demo/state?environment=staging")).json();
  assert.equal(staging.incidents.length, 0);
  const incidentPath = "/incidents/" + incident.id;
  const investigation = await (await request(base + incidentPath + "/investigation")).json();
  const actionId = investigation.actions[0].id;
  assert.equal((await post(incidentPath + "/acknowledge")).status, 200);
  assert.equal((await post(incidentPath + "/remediate", { actionId, mode: "dry-run" })).status, 200);
  assert.equal((await (await request(statePath)).json()).incidents[0].status, "acknowledged");
  assert.equal((await post(incidentPath + "/remediate", { actionId, mode: "execute" })).status, 200);
  assert.equal((await (await request(statePath)).json()).incidents[0].status, "resolved");
  assert.equal((await post("/demo/reset", { environment: "production" })).status, 200);
  assert.equal((await request(base + incidentPath + "/investigation")).status, 404);
  assert.equal(calls, 1);
});

test("JSON API errors and unrelated requests stay on the network", async () => {
  const missing = Response.json({ error: "Incident not found" }, { status: 404 });
  const request = createStaticDemoFetch(async () => missing);
  assert.equal(await request(base + "/incidents/missing/investigation"), missing);
  assert.equal(await request(statePath), missing);
  assert.equal(await request("/api/healthz"), missing);
});

test("network failures activate the fallback while aborted requests propagate", async () => {
  const error = new TypeError("Failed to fetch");
  const request = createStaticDemoFetch(async () => { throw error; });
  await assert.rejects(request(statePath, { signal: AbortSignal.abort() }), { name: "AbortError" });
  assert.equal((await request(statePath)).status, 200);
  assert.equal((await request(base + "/demo/state?environment=invalid")).status, 400);
});

test("an SPA rewrite can return HTML with an HTTP 200", async () => {
  const request = createStaticDemoFetch(async () =>
    new Response("<html>App shell</html>", { headers: { "content-type": "text/html" } }));
  assert.equal((await (await request(statePath)).json()).environment, "production");
});
