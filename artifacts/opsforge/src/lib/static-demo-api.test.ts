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

test("concurrent distinct incidents preserve unrelated failure impact and append telemetry", async () => {
  const request = createStaticDemoFetch(async () => new Response("<html>Not found</html>", { status: 404 }));
  const post = (path: string, body?: object) =>
    request(base + path, { method: "POST", body: JSON.stringify(body) });
  const read = async () => (await (await request(statePath)).json());
  const baseline = await read();
  const originalMetrics = baseline.metrics;
  const first = await post("/demo/failures", { environment: "production", failureType: "memory-leak" });
  assert.equal(first.status, 201);
  const memoryState = await first.json();
  const memoryId = memoryState.incidents[0].id;
  const second = await post("/demo/failures", { environment: "production", failureType: "api-degradation" });
  assert.equal(second.status, 201);
  const concurrent = await second.json();
  const apiId = concurrent.incidents[0].id;
  assert.equal(concurrent.incidents.filter((incident: {status: string}) => incident.status !== "resolved").length, 2);
  assert.equal(concurrent.services.find((service: {id: string}) => service.id === "queue-worker").status, "critical");
  assert.equal(concurrent.services.find((service: {id: string}) => service.id === "checkout-api").status, "critical");
  assert.ok(concurrent.metrics.at(-1).memory > originalMetrics.at(-1).memory);
  assert.ok(concurrent.metrics.at(-1).latencyMs > originalMetrics.at(-1).latencyMs);
  assert.ok(concurrent.metrics.at(-1).availability < originalMetrics.at(-1).availability);
  assert.deepEqual(concurrent.metrics.slice(0, originalMetrics.length), originalMetrics);
  const injectionTimes = concurrent.metrics.map((point: {timestamp: string | Date}) => new Date(point.timestamp).getTime());
  assert.ok(injectionTimes.every((t: number, index: number) => index === 0 || t > injectionTimes[index - 1]));
  assert.equal((await post("/demo/failures", { environment: "production", failureType: "memory-leak" })).status, 409);

  const lookup = async (id: string) =>
    (await (await request(base + "/incidents/" + id + "/investigation")).json()).actions[0].id;
  const recover = async (id: string) => {
    const actionId = await lookup(id);
    const dry = await post("/incidents/" + id + "/remediate", { actionId, mode: "dry-run" });
    assert.equal(dry.status, 200);
    assert.equal((await dry.json()).recoveryVerified, false);
    assert.equal((await post("/incidents/" + id + "/remediate", { actionId, mode: "execute" })).status, 200);
  };
  await recover(memoryId);
  const partial = await read();
  assert.equal(partial.services.find((service: {id: string}) => service.id === "queue-worker").status, "healthy");
  assert.equal(partial.services.find((service: {id: string}) => service.id === "checkout-api").status, "critical");
  assert.equal(partial.incidents.find((incident: {id: string}) => incident.id === apiId).status, "active");
  await recover(apiId);
  const recovered = await read();
  assert.ok(recovered.services.every((service: {status: string}) => service.status === "healthy"));
  assert.ok(recovered.containers.every((container: {podStatus: string}) => container.podStatus === "Running"));
  const timestamps = recovered.metrics.map((point: {timestamp: string | Date}) => new Date(point.timestamp).getTime());
  assert.ok(timestamps.every((t: number, index: number) => index === 0 || t > timestamps[index - 1]));
});

test("all supported failures can be injected and recovered independently", async () => {
  const types = [
    "database-exhaustion", "container-crash", "memory-leak", "dns-failure",
    "network-latency", "api-degradation", "failed-deployment",
  ];
  for (const failureType of types) {
    const request = createStaticDemoFetch(async () =>
      new Response("Unavailable", { status: 404 }));
    const post = (path: string, body?: object) =>
      request(base + path, { method: "POST", body: JSON.stringify(body) });
    const injected = await post("/demo/failures", { environment: "production", failureType });
    assert.equal(injected.status, 201, failureType);
    const state = await injected.json();
    const incident = state.incidents[0];
    assert.ok(state.services.some((service: {status: string}) => service.status !== "healthy"));
    const investigation = await (await request(base + "/incidents/" + incident.id + "/investigation")).json();
    assert.ok(investigation.evidence.length > 0, failureType);
    const actionId = investigation.actions[0].id;
    const dry = await post("/incidents/" + incident.id + "/remediate", {actionId, mode: "dry-run"});
    assert.equal(dry.status, 200);
    const afterDry = await (await request(statePath)).json();
    assert.equal(afterDry.incidents[0].status, "active", failureType);
    const recovery = await post("/incidents/" + incident.id + "/remediate", {actionId, mode: "execute"});
    assert.equal(recovery.status, 200, failureType);
    const after = await (await request(statePath)).json();
    assert.ok(after.services.every((service: {status: string}) => service.status === "healthy"), failureType);
  }
});

test("concurrent failures enforce four-active limit and environment isolation", async () => {
  const request = createStaticDemoFetch(async () => new Response("Not found", { status: 404 }));
  const post = (failureType: string) => request(base + "/demo/failures", {
    method: "POST", body: JSON.stringify({ environment: "production", failureType }),
  });
  for (const scenario of ["memory-leak", "api-degradation", "dns-failure", "container-crash"]) {
    assert.equal((await post(scenario)).status, 201);
  }
  const overflow = await post("network-latency");
  assert.equal(overflow.status, 409);
  assert.match((await overflow.json()).error, /Four incidents/);
  const staging = await (await request(base + "/demo/state?environment=staging")).json();
  assert.equal(staging.incidents.length, 0);
});
