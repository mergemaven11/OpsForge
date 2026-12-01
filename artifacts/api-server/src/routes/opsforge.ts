import { Router, type IRouter } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import {
  AcknowledgeOpsforgeIncidentParams,
  AcknowledgeOpsforgeIncidentResponse,
  GetOpsforgeDemoStateQueryParams,
  GetOpsforgeDemoStateResponse,
  GetOpsforgeIncidentInvestigationParams,
  GetOpsforgeIncidentInvestigationResponse,
  InjectOpsforgeFailureBody,
  InjectOpsforgeFailureResponse,
  RemediateOpsforgeIncidentBody,
  RemediateOpsforgeIncidentParams,
  RemediateOpsforgeIncidentResponse,
  ResetOpsforgeDemoBody,
  ResetOpsforgeDemoResponse,
  type Environment,
} from "@workspace/api-zod";
import type { Response } from "express";
import opsforgeDemoSession from "../middlewares/opsforgeDemoSession";
import {
  acknowledgeIncident,
  injectFailure,
  investigateIncident,
  remediateIncident,
  resetDemoState,
} from "../lib/opsforge-simulation";
import { StateConflictError } from "../lib/opsforge-errors";
import { readDemoState, updateDemoState } from "../lib/opsforge-state-store";

const router: IRouter = Router();
const supportedEnvironments: Environment[] = [
  "production",
  "staging",
  "development",
];

function sessionId(res: Response): string {
  const value: unknown = res.locals.opsforgeSessionId;
  if (typeof value !== "string") {
    throw new Error("Demo session middleware did not provide a session.");
  }
  return value;
}

async function locateIncident(
  id: string,
  incidentId: string,
): Promise<{ environment: Environment; state: Awaited<ReturnType<typeof readDemoState>> } | undefined> {
  for (const environment of supportedEnvironments) {
    const state = await readDemoState(id, environment);
    if (state.incidents.some((incident) => incident.id === incidentId)) {
      return { environment, state };
    }
  }
  return undefined;
}

router.use(opsforgeDemoSession);
router.use(
  rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      const sessionId = req.signedCookies?.opsforge_demo_session;
      return typeof sessionId === "string"
        ? sessionId
        : ipKeyGenerator(req.ip ?? "127.0.0.1");
    },
  }),
);

router.get("/opsforge/demo/state", async (req, res): Promise<void> => {
  const parsed = GetOpsforgeDemoStateQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const state = await readDemoState(
    sessionId(res),
    parsed.data.environment as Environment,
  );
  res.json(GetOpsforgeDemoStateResponse.parse(state));
});

router.post("/opsforge/demo/failures", async (req, res): Promise<void> => {
  const parsed = InjectOpsforgeFailureBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const state = await updateDemoState(
    sessionId(res),
    parsed.data.environment as Environment,
    (current) => {
      if (current.incidents.some((incident) => incident.status !== "resolved")) {
        throw new StateConflictError(
          "Resolve or reset the active demo incident before injecting another failure.",
        );
      }
      const next = injectFailure(current, parsed.data.failureType);
      return { state: next, result: next };
    },
  );
  res.status(201).json(InjectOpsforgeFailureResponse.parse(state));
});

router.get(
  "/opsforge/incidents/:incidentId/investigation",
  async (req, res): Promise<void> => {
    const parsed =
      GetOpsforgeIncidentInvestigationParams.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const located = await locateIncident(
      sessionId(res),
      parsed.data.incidentId,
    );
    if (!located) {
      res.status(404).json({ error: "Incident not found in this demo session." });
      return;
    }

    const investigation = investigateIncident(
      located.state,
      parsed.data.incidentId,
    );
    if (!investigation) {
      res.status(404).json({ error: "Incident not found in this demo session." });
      return;
    }
    res.json(
      GetOpsforgeIncidentInvestigationResponse.parse(investigation),
    );
  },
);

router.post(
  "/opsforge/incidents/:incidentId/acknowledge",
  async (req, res): Promise<void> => {
    const parsed = AcknowledgeOpsforgeIncidentParams.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const located = await locateIncident(
      sessionId(res),
      parsed.data.incidentId,
    );
    if (!located) {
      res.status(404).json({ error: "Incident not found in this demo session." });
      return;
    }

    const incident = await updateDemoState(
      sessionId(res),
      located.environment,
      (current) => {
        const updated = acknowledgeIncident(
          current,
          parsed.data.incidentId,
        );
        return { state: updated.state, result: updated.incident };
      },
    );
    if (!incident) {
      res.status(404).json({ error: "Incident not found in this demo session." });
      return;
    }
    res.json(AcknowledgeOpsforgeIncidentResponse.parse(incident));
  },
);

router.post(
  "/opsforge/incidents/:incidentId/remediate",
  async (req, res): Promise<void> => {
    const params = RemediateOpsforgeIncidentParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    const body = RemediateOpsforgeIncidentBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: body.error.message });
      return;
    }

    const located = await locateIncident(sessionId(res), params.data.incidentId);
    if (!located) {
      res.status(404).json({ error: "Incident not found in this demo session." });
      return;
    }

    const result = await updateDemoState(
      sessionId(res),
      located.environment,
      (current) => {
        const outcome = remediateIncident(
          current,
          params.data.incidentId,
          body.data.actionId,
          body.data.mode,
        );
        if (!outcome) {
          return { state: current, result: undefined };
        }
        return { state: outcome.state, result: outcome.result };
      },
    );
    if (!result) {
      res.status(404).json({ error: "Incident not found in this demo session." });
      return;
    }
    res.json(RemediateOpsforgeIncidentResponse.parse(result));
  },
);

router.post("/opsforge/demo/reset", async (req, res): Promise<void> => {
  const parsed = ResetOpsforgeDemoBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const state = await updateDemoState(
    sessionId(res),
    parsed.data.environment as Environment,
    (current) => {
      const next = resetDemoState(current.environment);
      return { state: next, result: next };
    },
  );
  res.json(ResetOpsforgeDemoResponse.parse(state));
});

export default router;
