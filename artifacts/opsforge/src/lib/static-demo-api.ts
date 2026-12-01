import type { FetchTransport } from "@workspace/api-client-react";
import {
  GetOpsforgeDemoStateQueryParams,
  InjectOpsforgeFailureBody,
  RemediateOpsforgeIncidentBody,
  ResetOpsforgeDemoBody,
  type DemoState,
  type Environment,
} from "@workspace/api-zod";
import {
  acknowledgeIncident,
  createBaselineState,
  injectFailure,
  investigateIncident,
  remediateIncident,
  resetDemoState,
} from "../../../api-server/src/lib/opsforge-simulation";
import {
  InvalidSimulationActionError,
  StateConflictError,
} from "../../../api-server/src/lib/opsforge-errors";

const demoBase = "/api/opsforge/demo/";
const incidentRoute = /^\/api\/opsforge\/incidents\/([^/]+)\/(investigation|acknowledge|remediate)$/;

function isDemoRoute(method: string, path: string): boolean {
  const incidentAction = incidentRoute.exec(path)?.[2];
  if (method === "GET") {
    return path === demoBase + "state" || incidentAction === "investigation";
  }
  return method === "POST" && (
    path === demoBase + "failures" || path === demoBase + "reset" ||
    incidentAction === "acknowledge" || incidentAction === "remediate"
  );
}

function errorResponse(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

async function readBody(init?: RequestInit): Promise<unknown> {
  if (init?.body == null) return undefined;
  const body = await new Response(init.body).text();
  return body ? JSON.parse(body) : undefined;
}

export function createStaticDemoFetch(network: FetchTransport = fetch): FetchTransport {
  const states = new Map<Environment, DemoState>();
  let local = false;

  function getState(environment: Environment): DemoState {
    const state = states.get(environment) ?? createBaselineState(environment);
    states.set(environment, state);
    return state;
  }

  async function handle(url: URL, init?: RequestInit): Promise<Response> {
    if (url.pathname === demoBase + "state") {
      const parsed = GetOpsforgeDemoStateQueryParams.safeParse(Object.fromEntries(url.searchParams));
      return parsed.success
        ? Response.json(getState(parsed.data.environment))
        : errorResponse(400, parsed.error.message);
    }

    if (url.pathname === demoBase + "failures") {
      const parsed = InjectOpsforgeFailureBody.safeParse(await readBody(init));
      if (!parsed.success) return errorResponse(400, parsed.error.message);
      const { environment, failureType } = parsed.data;
      const current = getState(environment);
      if (current.incidents.some((incident) => incident.status !== "resolved")) {
        return errorResponse(409, "Resolve or reset the active demo incident before injecting another failure.");
      }
      const state = injectFailure(current, failureType);
      states.set(environment, state);
      return Response.json(state, { status: 201 });
    }

    if (url.pathname === demoBase + "reset") {
      const parsed = ResetOpsforgeDemoBody.safeParse(await readBody(init));
      if (!parsed.success) return errorResponse(400, parsed.error.message);
      const state = resetDemoState(parsed.data.environment);
      states.set(state.environment, state);
      return Response.json(state);
    }

    const match = incidentRoute.exec(url.pathname);
    if (!match) return errorResponse(404, "Route not found.");
    const id = decodeURIComponent(match[1]);
    const action = match[2];
    const remedy = action === "remediate"
      ? RemediateOpsforgeIncidentBody.safeParse(await readBody(init))
      : undefined;
    if (remedy && !remedy.success) return errorResponse(400, remedy.error.message);

    const state = [...states.values()].find((value) =>
      value.incidents.some((incident) => incident.id === id));
    if (state) {
      if (action === "investigation") {
        const result = investigateIncident(state, id);
        if (result) return Response.json(result);
      } else if (action === "acknowledge") {
        const updated = acknowledgeIncident(state, id);
        if (updated.incident) {
          states.set(state.environment, updated.state);
          return Response.json(updated.incident);
        }
      } else if (remedy?.success) {
        const updated = remediateIncident(state, id, remedy.data.actionId, remedy.data.mode);
        if (updated) {
          states.set(state.environment, updated.state);
          return Response.json(updated.result);
        }
      }
    }
    return errorResponse(404, "Incident not found in this demo session.");
  }

  return async (input, init) => {
    // The generated demo client calls same-origin, root-relative URLs.
    if (typeof input !== "string" || !input.startsWith("/api/")) return network(input, init);
    const url = new URL(input, "https://opsforge.invalid");
    if (!isDemoRoute((init?.method ?? "GET").toUpperCase(), url.pathname)) {
      return network(input, init);
    }

    init?.signal?.throwIfAborted();
    if (!local) {
      try {
        const response = await network(input, init);
        const type = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
        const json = type === "application/json" || type?.endsWith("+json");
        const missing = response.status === 404 && !json;
        const spaRewrite = response.ok && type === "text/html";
        if (!missing && !spaRewrite) return response;
      } catch (error) {
        if (init?.signal?.aborted || !(error instanceof TypeError)) throw error;
      }
      init?.signal?.throwIfAborted();
      local = true;
    }

    try {
      return await handle(url, init);
    } catch (error) {
      if (error instanceof StateConflictError) return errorResponse(409, error.message);
      if (error instanceof InvalidSimulationActionError || error instanceof SyntaxError || error instanceof URIError) {
        return errorResponse(400, error.message);
      }
      throw error;
    }
  };
}
