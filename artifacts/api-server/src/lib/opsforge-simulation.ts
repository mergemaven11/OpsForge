import { randomUUID } from "node:crypto";
import type {
  DemoState,
  Environment,
  FailureInput,
  Incident,
  Investigation,
  RemediationAction,
  RemediationResult,
} from "@workspace/api-zod";
import {
  InvalidSimulationActionError,
  StateConflictError,
} from "./opsforge-errors";

type FailureType = FailureInput["failureType"];

interface FailureRule {
  title: string;
  severity: Incident["severity"];
  cause: string;
  serviceIds: string[];
  message: string;
  details: Record<string, string | number | boolean>;
  actionId: string;
  actionLabel: string;
  actionDescription: string;
  podStatus?: "CrashLoopBackOff" | "OOMKilled" | "ImagePullBackOff";
}

const serviceNames: Record<string, string> = {
  "edge-gateway": "Edge gateway",
  "checkout-api": "Checkout API",
  "queue-worker": "Queue worker",
  "postgres-primary": "PostgreSQL primary",
  "dns-resolver": "DNS resolver",
};

const failureRules: Record<FailureType, FailureRule> = {
  "database-exhaustion": {
    title: "Database connection pool exhausted",
    severity: "P1",
    cause: "database-exhaustion",
    serviceIds: ["postgres-primary", "checkout-api", "queue-worker"],
    message:
      "Connection pool reached its configured 100/100 limit; requests entered the wait queue.",
    details: {
      event: "db.pool.exhausted",
      inUse: 100,
      configuredLimit: 100,
      waiters: 28,
    },
    actionId: "restore-connection-pool",
    actionLabel: "Restore connection pool baseline",
    actionDescription:
      "Reset the simulated pool to its configured baseline and verify service recovery.",
  },
  "container-crash": {
    title: "Queue worker entering crash loop",
    severity: "P2",
    cause: "container-crash",
    serviceIds: ["queue-worker"],
    message:
      "Readiness probes failed repeatedly; the simulated pod entered CrashLoopBackOff.",
    details: {
      event: "kubernetes.pod.crash_loop",
      namespace: "commerce",
      pod: "queue-worker-6d8f",
      restartCount: 4,
      observedStatus: "CrashLoopBackOff",
    },
    actionId: "restart-unhealthy-pod",
    actionLabel: "Restart unhealthy pod",
    actionDescription:
      "Restart the simulated worker pod and verify its readiness probes.",
    podStatus: "CrashLoopBackOff",
  },
  "memory-leak": {
    title: "Worker memory limit exceeded",
    severity: "P2",
    cause: "memory-leak",
    serviceIds: ["queue-worker"],
    message:
      "Container reached its configured 512 MiB limit; the simulated kernel recorded OOMKilled.",
    details: {
      event: "container.oom_killed",
      memoryLimitMiB: 512,
      observedMemoryPercent: 100,
      pod: "queue-worker-6d8f",
      observedStatus: "OOMKilled",
    },
    actionId: "replace-memory-pressure-pod",
    actionLabel: "Replace memory-pressured pod",
    actionDescription:
      "Replace the simulated pod with a clean instance and verify resource usage.",
    podStatus: "OOMKilled",
  },
  "dns-failure": {
    title: "Service discovery lookup failures",
    severity: "P1",
    cause: "dns-failure",
    serviceIds: ["dns-resolver", "checkout-api"],
    message:
      "Synthetic resolver health check failed; checkout requests could not resolve the database hostname.",
    details: {
      event: "dns.lookup.timeout",
      hostname: "postgres-primary.internal",
      resolver: "dns-resolver",
      timeoutMs: 2000,
    },
    actionId: "restore-dns-resolver",
    actionLabel: "Restore DNS resolver",
    actionDescription:
      "Restore the simulated resolver baseline and verify service discovery.",
  },
  "network-latency": {
    title: "Elevated service-mesh latency",
    severity: "P2",
    cause: "network-latency",
    serviceIds: ["edge-gateway", "checkout-api"],
    message:
      "Injected mesh delay is visible on the simulated gateway-to-checkout service link.",
    details: {
      event: "mesh.latency.injected",
      source: "edge-gateway",
      destination: "checkout-api",
      injectedDelayMs: 650,
    },
    actionId: "remove-injected-mesh-delay",
    actionLabel: "Remove injected mesh delay",
    actionDescription:
      "Remove the simulated transit delay and compare latency with baseline.",
  },
  "api-degradation": {
    title: "Checkout API error rate elevated",
    severity: "P2",
    cause: "api-degradation",
    serviceIds: ["checkout-api", "edge-gateway"],
    message:
      "Synthetic request probe recorded elevated 5xx responses from the checkout API.",
    details: {
      event: "http.synthetic_probe.failure",
      service: "checkout-api",
      statusCode: 503,
      consecutiveFailures: 5,
    },
    actionId: "rollback-degraded-api-scenario",
    actionLabel: "Roll back simulated API degradation",
    actionDescription:
      "Restore the simulated API service to its healthy baseline and rerun probes.",
  },
  "failed-deployment": {
    title: "Deployment failed readiness checks",
    severity: "P2",
    cause: "failed-deployment",
    serviceIds: ["checkout-api"],
    message:
      "The simulated release failed its readiness check and entered ImagePullBackOff; no real deployment was attempted.",
    details: {
      event: "deployment.readiness.failed",
      release: "checkout-api-demo-r17",
      observedStatus: "ImagePullBackOff",
      deploymentPerformed: false,
    },
    actionId: "rollback-failed-demo-release",
    actionLabel: "Roll back failed demo release",
    actionDescription:
      "Revert the simulated release record and verify the previous healthy revision.",
    podStatus: "ImagePullBackOff",
  },
};

const runbookDefinitions: DemoState["runbooks"] = Object.values(failureRules).map(
  (rule) => ({
    id: rule.actionId,
    title: rule.actionLabel,
    category: rule.cause,
    summary: rule.actionDescription,
    actionId: rule.actionId,
    version: 1,
    revisions: [],
    executions: [],
  }),
);

function buildMetricPoint(timestamp: Date, index: number) {
  const wave = Math.sin(index * 0.7);
  const fineWave = Math.cos(index * 1.13);
  return {
    timestamp,
    cpu: Math.round(38 + wave * 5 + fineWave * 2),
    memory: Math.round(56 + Math.sin(index * 0.31) * 3),
    latencyMs: Math.round(92 + wave * 11 + fineWave * 4),
    networkInMbps: Math.round(112 + Math.cos(index * 0.47) * 19),
    networkOutMbps: Math.round(78 + Math.sin(index * 0.53) * 15),
    availability: Number((99.97 - Math.abs(wave) * 0.02).toFixed(2)),
  };
}

function buildBaseState(environment: Environment, now: number): DemoState {
  const metrics = Array.from({ length: 24 }, (_, index) => {
    const timestamp = new Date(now - (23 - index) * 30_000);
    return buildMetricPoint(timestamp, index);
  });

  return {
    environment,
    generatedAt: new Date(now),
    simulationLabel: "SIMULATED · isolated recruiter session",
    metrics,
    services: [
      {
        id: "edge-gateway",
        name: serviceNames["edge-gateway"],
        status: "healthy",
        latencyMs: 38,
        availability: 99.99,
        region: "us-east-1",
        dependencies: ["checkout-api", "dns-resolver"],
      },
      {
        id: "checkout-api",
        name: serviceNames["checkout-api"],
        status: "healthy",
        latencyMs: 91,
        availability: 99.97,
        region: "us-east-1",
        dependencies: ["postgres-primary", "queue-worker", "dns-resolver"],
      },
      {
        id: "queue-worker",
        name: serviceNames["queue-worker"],
        status: "healthy",
        latencyMs: 118,
        availability: 99.96,
        region: "us-east-1",
        dependencies: ["postgres-primary", "dns-resolver"],
      },
      {
        id: "postgres-primary",
        name: serviceNames["postgres-primary"],
        status: "healthy",
        latencyMs: 12,
        availability: 99.99,
        region: "us-east-1",
        dependencies: [],
      },
      {
        id: "dns-resolver",
        name: serviceNames["dns-resolver"],
        status: "healthy",
        latencyMs: 2,
        availability: 99.99,
        region: "us-east-1",
        dependencies: [],
      },
    ],
    containers: [
      {
        id: "gateway-pod",
        name: "edge-gateway-75c9",
        cluster: "demo-us-east-1",
        namespace: "edge",
        podStatus: "Running",
        restarts: 0,
        cpuPercent: 31,
        memoryPercent: 48,
        image: "opsforge/edge-gateway:demo",
        serviceId: "edge-gateway",
      },
      {
        id: "checkout-pod",
        name: "checkout-api-5f74",
        cluster: "demo-us-east-1",
        namespace: "commerce",
        podStatus: "Running",
        restarts: 0,
        cpuPercent: 42,
        memoryPercent: 57,
        image: "opsforge/checkout-api:demo",
        serviceId: "checkout-api",
      },
      {
        id: "worker-pod",
        name: "queue-worker-6d8f",
        cluster: "demo-us-east-1",
        namespace: "commerce",
        podStatus: "Running",
        restarts: 1,
        cpuPercent: 35,
        memoryPercent: 61,
        image: "opsforge/queue-worker:demo",
        serviceId: "queue-worker",
      },
      {
        id: "postgres-pod",
        name: "postgres-primary-0",
        cluster: "demo-us-east-1",
        namespace: "data",
        podStatus: "Running",
        restarts: 0,
        cpuPercent: 26,
        memoryPercent: 64,
        image: "postgres:demo",
        serviceId: "postgres-primary",
      },
      {
        id: "dns-pod",
        name: "dns-resolver-7f59",
        cluster: "demo-us-east-1",
        namespace: "system",
        podStatus: "Running",
        restarts: 0,
        cpuPercent: 11,
        memoryPercent: 29,
        image: "opsforge/dns-resolver:demo",
        serviceId: "dns-resolver",
      },
    ],
    incidents: [],
    logs: [],
    runbooks: runbookDefinitions.map((runbook) => ({
      ...runbook,
      revisions: [{ version: runbook.version, title: runbook.title, summary: runbook.summary, updatedAt: new Date(now) }],
      executions: [],
    })),
  };
}

function addLog(
  state: DemoState,
  level: "INFO" | "WARN" | "ERROR" | "FATAL",
  service: string,
  message: string,
  incidentId: string | null,
  details: Record<string, string | number | boolean>,
  timestamp = new Date(),
): DemoState["logs"][number] {
  return {
    id: `log-${randomUUID()}`,
    timestamp,
    level,
    service,
    message,
    correlationId: `corr-${randomUUID().slice(0, 12)}`,
    incidentId,
    details: JSON.stringify(details),
  };
}

export function createBaselineState(environment: Environment): DemoState {
  const state = buildBaseState(environment, Date.now());
  const timestamp = new Date();
  state.logs = [
    addLog(
      state,
      "INFO",
      "opsforge-simulator",
      "Healthy synthetic baseline initialized for this isolated demo session.",
      null,
      { source: "deterministic-simulator", environment },
      timestamp,
    ),
  ];
  return state;
}

function applyFailureTelemetry(
  state: DemoState,
  failureType: FailureType,
): void {
  state.metrics = state.metrics.map((point, index) => {
    if (index < state.metrics.length - 6) return point;
    const latestFactor = 1 + (index - (state.metrics.length - 6) + 1) * 0.12;
    const next = { ...point };
    switch (failureType) {
      case "database-exhaustion":
        next.cpu = Math.min(98, Math.round(point.cpu + 18 * latestFactor));
        next.latencyMs = Math.round(point.latencyMs + 280 * latestFactor);
        next.availability = Math.max(96, Number((point.availability - 0.35 * latestFactor).toFixed(2)));
        break;
      case "container-crash":
      case "failed-deployment":
        next.latencyMs = Math.round(point.latencyMs + 180 * latestFactor);
        next.availability = Math.max(97, Number((point.availability - 0.25 * latestFactor).toFixed(2)));
        break;
      case "memory-leak":
        next.memory = Math.min(100, Math.round(point.memory + 12 * latestFactor));
        next.cpu = Math.min(98, Math.round(point.cpu + 11 * latestFactor));
        break;
      case "dns-failure":
        next.latencyMs = Math.round(point.latencyMs + 240 * latestFactor);
        next.availability = Math.max(95, Number((point.availability - 0.55 * latestFactor).toFixed(2)));
        break;
      case "network-latency":
        next.latencyMs = Math.round(point.latencyMs + 650);
        next.networkInMbps = Math.round(point.networkInMbps * 0.78);
        break;
      case "api-degradation":
        next.cpu = Math.min(98, Math.round(point.cpu + 23 * latestFactor));
        next.latencyMs = Math.round(point.latencyMs + 210 * latestFactor);
        next.availability = Math.max(94, Number((point.availability - 0.8 * latestFactor).toFixed(2)));
        break;
    }
    return next;
  });
}

export function injectFailure(
  current: DemoState,
  failureType: FailureType,
): DemoState {
  if (current.incidents.some((incident) => incident.status !== "resolved")) {
    throw new Error("An unresolved simulated incident already exists.");
  }

  const rule = failureRules[failureType];
  const now = new Date();
  const incidentId = `inc-${randomUUID()}`;
  const impactedServices = rule.serviceIds.map((id) => serviceNames[id] ?? id);
  const incident: Incident = {
    id: incidentId,
    title: rule.title,
    severity: rule.severity,
    status: "active",
    environment: current.environment,
    impactedServices,
    openedAt: now,
    acknowledgedAt: null,
    resolvedAt: null,
    summary: `${rule.title}. A deterministic failure was injected into the isolated ${current.environment} simulation.`,
    causeType: failureType,
  };

  const next: DemoState = {
    ...current,
    generatedAt: now,
    incidents: [incident, ...current.incidents],
    services: current.services.map((service) => {
      if (!rule.serviceIds.includes(service.id)) return service;
      const rootService = service.id === rule.serviceIds[0];
      return {
        ...service,
        status: rootService ? "critical" : "degraded",
        latencyMs: Math.max(service.latencyMs, failureType === "network-latency" ? 688 : 340),
        availability: Math.min(service.availability, 98.7),
      };
    }),
    containers: current.containers.map((container) => {
      if (!rule.podStatus || !rule.serviceIds.includes(container.serviceId)) {
        return container;
      }
      return {
        ...container,
        podStatus: rule.podStatus,
        restarts: container.restarts + (rule.podStatus === "CrashLoopBackOff" ? 3 : 0),
        memoryPercent:
          rule.podStatus === "OOMKilled" ? 100 : container.memoryPercent,
      };
    }),
  };

  applyFailureTelemetry(next, failureType);
  next.logs = [
    addLog(
      next,
      rule.severity === "P1" ? "FATAL" : "ERROR",
      serviceNames[rule.serviceIds[0]] ?? rule.serviceIds[0],
      rule.message,
      incidentId,
      { ...rule.details, incidentId, environment: current.environment },
      now,
    ),
    ...current.logs,
  ];
  return next;
}

export function acknowledgeIncident(
  state: DemoState,
  incidentId: string,
): { state: DemoState; incident: Incident | undefined } {
  const incident = state.incidents.find((item) => item.id === incidentId);
  if (!incident) return { state, incident: undefined };
  if (incident.status !== "active") return { state, incident };

  const now = new Date();
  const updatedIncident = {
    ...incident,
    status: "acknowledged" as const,
    acknowledgedAt: incident.acknowledgedAt ?? now,
  };
  const next = {
    ...state,
    generatedAt: now,
    incidents: state.incidents.map((item) =>
      item.id === incidentId ? updatedIncident : item,
    ),
  };
  next.logs = [
    addLog(
      next,
      "INFO",
      "incident-management",
      "Incident acknowledged in the simulated incident timeline.",
      incidentId,
      { event: "incident.acknowledged", incidentId },
      now,
    ),
    ...state.logs,
  ];
  return { state: next, incident: updatedIncident };
}

export function investigateIncident(
  state: DemoState,
  incidentId: string,
): Investigation | undefined {
  const incident = state.incidents.find((item) => item.id === incidentId);
  if (!incident) return undefined;

  // The diagnostic engine does not read the injected causeType. Match
  // observed structured events and service identity against every rule.
  const events = state.logs.filter((log) => log.incidentId === incidentId);
  const candidates = Object.values(failureRules).flatMap((rule) => {
    const matches = events.flatMap((log) => {
      if (log.level !== "ERROR" && log.level !== "FATAL") return [];
      if (log.service !== serviceNames[rule.serviceIds[0]]) return [];
      try {
        const details = JSON.parse(log.details) as Record<string, unknown> | null;
        if (!details || details.event !== rule.details.event) return [];
        const fields = Object.entries(rule.details).filter(([key]) => key !== "event");
        const matchingFields = fields.filter(([key, value]) => details[key] === value).length;
        return [{ log, matchingFields, totalFields: fields.length }];
      } catch {
        return [];
      }
    });
    if (!matches.length) return [];
    const strength = Math.max(...matches.map((match) =>
      (2 + match.matchingFields) / (2 + match.totalFields)));
    return [{ rule, matches, strength }];
  }).sort((a, b) => b.strength - a.strength || a.rule.cause.localeCompare(b.rule.cause));

  const evidence: Investigation["evidence"] = [];
  for (const candidate of candidates) {
    for (const { log } of candidate.matches) {
      if (evidence.some((item) => item.id === log.id)) continue;
      evidence.push({
        id: log.id,
        source: `Structured log · ${log.service}`,
        observedAt: log.timestamp,
        observation: log.message,
        supports: candidate.rule.cause,
      });
    }
  }
  // Do not attach current telemetry to historical incidents: the latest
  // sample may describe a different failure or an already recovered system.
  const hypotheses: Investigation["hypotheses"] = candidates.map((candidate, index) => ({
    rank: index + 1,
    cause: candidate.rule.title,
    confidence: candidate.strength,
    evidenceIds: candidate.matches.map(({ log }) => log.id),
    explanation: "Matched the recorded error event, emitting service and structured diagnostic fields. Score measures rule coverage, not statistical probability.",
  }));
  const best = candidates[0];
  const unambiguous = best && best.strength === 1 &&
    (!candidates[1] || best.strength > candidates[1].strength);
  const actions: RemediationAction[] = unambiguous && incident.status !== "resolved"
    ? [{ id: best.rule.actionId, label: best.rule.actionLabel, description: best.rule.actionDescription, mode: "execute" }]
    : [];
  return {
    incident,
    evidence,
    hypotheses,
    actions,
    diagnosticNote: candidates.length
      ? "Diagnosis is derived from incident-scoped structured error events. Remediation requires a complete, unambiguous rule match."
      : "No supporting diagnostic event matched. No root cause or remediation is inferred.",
  };
}

function addRecoveryTelemetry(
  metrics: DemoState["metrics"],
): DemoState["metrics"] {
  const now = Date.now();
  const recoverySamples = Array.from({ length: 3 }, (_, index) =>
    buildMetricPoint(new Date(now - (2 - index) * 30_000), metrics.length + index),
  );
  return [...metrics.slice(-21), ...recoverySamples];
}

export function remediateIncident(
  state: DemoState,
  incidentId: string,
  actionId: string,
  mode: "dry-run" | "execute",
): { state: DemoState; result: RemediationResult } | undefined {
  const incident = state.incidents.find((item) => item.id === incidentId);
  if (!incident || !incident.causeType || !(incident.causeType in failureRules)) {
    return undefined;
  }
  if (incident.status === "resolved") {
    throw new StateConflictError("This incident is already resolved.");
  }

  const rule = failureRules[incident.causeType as FailureType];
  const diagnosis = investigateIncident(state, incidentId);
  if (rule.actionId !== actionId || !diagnosis?.actions.some((action) => action.id === actionId)) {
    throw new InvalidSimulationActionError(
      "That remediation action does not match the recorded evidence.",
    );
  }

  if (mode === "dry-run") {
    return {
      state,
      result: {
        status: "dry-run-complete",
        summary: `${rule.actionLabel} passed a dry-run check. No simulated state was changed.`,
        actionId,
        recoveryVerified: false,
        state,
      },
    };
  }

  const now = new Date();
  const next: DemoState = {
    ...state,
    generatedAt: now,
    services: state.services.map((service) => ({
      ...service,
      status: "healthy",
      latencyMs:
        service.id === "edge-gateway"
          ? 38
          : service.id === "postgres-primary"
            ? 12
            : service.id === "dns-resolver"
              ? 2
              : service.id === "queue-worker"
                ? 118
                : 91,
      availability: 99.97,
    })),
    containers: state.containers.map((container) => ({
      ...container,
      podStatus: "Running",
      memoryPercent:
        container.serviceId === "queue-worker" ? 61 : container.memoryPercent,
      restarts:
        container.serviceId === "queue-worker"
          ? container.restarts + 1
          : container.restarts,
    })),
    incidents: state.incidents.map((item) =>
      item.id === incidentId
        ? { ...item, status: "resolved", resolvedAt: now }
        : item,
    ),
    metrics: addRecoveryTelemetry(state.metrics),
  };
  next.logs = [
    addLog(
      next,
      "INFO",
      "remediation-simulator",
      `${rule.actionLabel} completed. Simulated health checks returned to baseline.`,
      incidentId,
      {
        event: "remediation.simulated",
        actionId,
        recoveryVerified: true,
        externalSystemsTouched: false,
      },
      now,
    ),
    ...state.logs,
  ];

  const recoveryVerified =
    next.services.every((service) => service.status === "healthy") &&
    next.containers.every((container) => container.podStatus === "Running") &&
    next.incidents.find((item) => item.id === incidentId)?.status === "resolved";
  const result: RemediationResult = {
    status: "simulated-recovery",
    summary: recoveryVerified
      ? "The simulated remediation completed and post-action health checks passed."
      : "The simulated remediation ran, but the post-action health checks did not confirm recovery.",
    actionId,
    recoveryVerified,
    state: next,
  };
  return { state: next, result };
}

export function resetDemoState(environment: Environment): DemoState {
  return createBaselineState(environment);
}
