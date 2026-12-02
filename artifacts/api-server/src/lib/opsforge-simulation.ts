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
    id: `log-${crypto.randomUUID()}`,
    timestamp,
    level,
    service,
    message,
    correlationId: `corr-${crypto.randomUUID().slice(0, 12)}`,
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

const MAX_ACTIVE_INCIDENTS = 4;
const MAX_HISTORY = 120;
const MAX_METRIC_SAMPLES = 120;

function currentRules(state: DemoState) {
  return state.incidents
    .filter((incident) => incident.status !== "resolved" && incident.causeType && incident.causeType in failureRules)
    .map((incident) => failureRules[incident.causeType as FailureType]);
}

/** Health is a projection of every outstanding incident, not a mutation of a prior snapshot. */
function projectHealth(state: DemoState): DemoState {
  const rules = currentRules(state);
  const baseline = buildBaseState(state.environment, state.generatedAt.getTime());
  const services = baseline.services.map((service) => {
    const impacting = rules.filter((rule) => rule.serviceIds.includes(service.id));
    if (impacting.length === 0) return service;
    const critical = impacting.some((rule) => rule.serviceIds[0] === service.id);
    return {
      ...service,
      status: critical ? "critical" as const : "degraded" as const,
      latencyMs: Math.max(service.latencyMs, ...impacting.map((rule) => rule.cause === "network-latency" ? 688 : 340)),
      availability: Math.max(90, Number((service.availability - impacting.length * 1.27).toFixed(2))),
    };
  });
  const containers = state.containers.map((container) => {
    const baselinePod = baseline.containers.find((item) => item.id === container.id);
    const impacting = rules.filter((rule) => rule.serviceIds.includes(container.serviceId));
    const abnormal = impacting.find((rule) => rule.podStatus);
    return {
      ...container,
      podStatus: (abnormal?.podStatus ?? "Running") as DemoState["containers"][number]["podStatus"],
      cpuPercent: Math.min(100, (baselinePod?.cpuPercent ?? container.cpuPercent) + impacting.length * 12),
      memoryPercent: abnormal?.podStatus === "OOMKilled" ? 100 :
        Math.min(100, (baselinePod?.memoryPercent ?? container.memoryPercent) + impacting.length * 9),
    };
  });
  return { ...state, services, containers };
}

/** Event-aligned samples preserve historical signals and keep time strictly increasing. */
function appendTelemetry(state: DemoState): DemoState {
  const rules = currentRules(state);
  const previous = state.metrics.at(-1);
  const timestamp = new Date(Math.max(Date.now(), (previous?.timestamp.getTime() ?? 0) + 1));
  const point = buildMetricPoint(timestamp, state.metrics.length);
  for (const rule of rules) {
    switch (rule.cause) {
      case "database-exhaustion":
        point.cpu += 18; point.latencyMs += 280; point.availability -= 0.35; break;
      case "container-crash":
      case "failed-deployment":
        point.latencyMs += 180; point.availability -= 0.25; break;
      case "memory-leak":
        point.memory += 20; point.cpu += 11; point.latencyMs += 95; point.availability -= 0.18; break;
      case "dns-failure":
        point.latencyMs += 240; point.availability -= 0.55; break;
      case "network-latency":
        point.latencyMs += 650; point.networkInMbps *= 0.78; point.availability -= 0.2; break;
      case "api-degradation":
        point.cpu += 23; point.latencyMs += 210; point.availability -= 0.8; break;
    }
  }
  point.cpu = Math.min(100, Math.round(point.cpu));
  point.memory = Math.min(100, Math.round(point.memory));
  point.networkInMbps = Math.max(0, Math.round(point.networkInMbps));
  point.latencyMs = Math.round(point.latencyMs);
  point.availability = Number(Math.max(0, Math.min(100, point.availability)).toFixed(2));
  return { ...state, generatedAt: timestamp, metrics: [...state.metrics, point].slice(-MAX_METRIC_SAMPLES) };
}

export function injectFailure(current: DemoState, failureType: FailureType): DemoState {
  const rule = failureRules[failureType];
  if (!rule) throw new InvalidSimulationActionError("Unsupported simulation failure type.");
  const open = current.incidents.filter((incident) => incident.status !== "resolved");
  if (open.some((incident) => incident.causeType === failureType)) {
    throw new StateConflictError("This scenario is already active. Resolve it before injecting the same failure again.");
  }
  if (open.length >= MAX_ACTIVE_INCIDENTS) {
    throw new StateConflictError("Four incidents are already active. Resolve an incident before injecting another failure.");
  }

  const now = new Date();
  const incidentId = `inc-${crypto.randomUUID()}`;
  const incident: Incident = {
    id: incidentId,
    title: rule.title,
    severity: rule.severity,
    status: "active",
    environment: current.environment,
    impactedServices: rule.serviceIds.map((id) => serviceNames[id] ?? id),
    openedAt: now,
    acknowledgedAt: null,
    resolvedAt: null,
    summary: `${rule.title}. A deterministic failure was injected into the isolated ${current.environment} simulation.`,
    causeType: failureType,
  };
  const next = projectHealth({
    ...current,
    generatedAt: now,
    incidents: (() => {
      const newest = [incident, ...current.incidents];
      // Never evict an unresolved incident to satisfy the history bound.
      const unresolved = newest.filter((item) => item.status !== "resolved");
      const resolved = newest.filter((item) => item.status === "resolved")
        .slice(0, MAX_HISTORY - unresolved.length);
      const retainedIds = new Set([...unresolved, ...resolved].map((item) => item.id));
      return newest.filter((item) => retainedIds.has(item.id));
    })(),
    containers: current.containers.map((container) => ({
      ...container,
      restarts: container.restarts + (rule.podStatus === "CrashLoopBackOff" && container.serviceId === rule.serviceIds[0] ? 3 : 0),
    })),
  });
  const updated = appendTelemetry(next);
  updated.logs = [
    addLog(updated, rule.severity === "P1" ? "FATAL" : "ERROR",
      serviceNames[rule.serviceIds[0]] ?? rule.serviceIds[0], rule.message,
      incidentId, { ...rule.details, incidentId, environment: current.environment }, updated.generatedAt),
    ...current.logs,
  ].slice(0, MAX_HISTORY);
  return updated;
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
  if (!incident.causeType || !(incident.causeType in failureRules)) {
    return {
      incident,
      evidence: [],
      hypotheses: [],
      actions: [],
      diagnosticNote:
        "No deterministic rule matched this incident. No root cause or supporting evidence was inferred.",
    };
  }

  const rule = failureRules[incident.causeType as FailureType];
  const eventLogs = state.logs.filter((log) => log.incidentId === incidentId);
  const evidence = eventLogs.map((log) => ({
    id: log.id,
    source: `Structured log · ${log.service}`,
    observedAt: log.timestamp,
    observation: log.message,
    supports: rule.cause,
  }));
  const metric = state.metrics.at(-1);
  if (metric) {
    evidence.push({
      id: `metric-latency-${incidentId}`,
      source: "Synthetic telemetry · most recent sample",
      observedAt: metric.timestamp,
      observation: `Latency ${metric.latencyMs} ms · CPU ${metric.cpu}% · memory ${metric.memory}% · availability ${metric.availability}%.`,
      supports: "impact-correlation",
    });
  }
  const evidenceIds = evidence.map((item) => item.id);
  const actions: RemediationAction[] = [
    {
      id: rule.actionId,
      label: rule.actionLabel,
      description: rule.actionDescription,
      mode: "execute",
    },
  ];

  return {
    incident,
    evidence,
    hypotheses:
      evidence.length > 0
        ? [
            {
              rank: 1,
              cause: rule.title,
              confidence: 0.92,
              evidenceIds,
              explanation:
                "The deterministic rule matched the recorded injected-failure event and the affected service telemetry. The score is a rule-match strength, not a statistical probability.",
            },
          ]
        : [],
    actions,
    diagnosticNote:
      "Only events recorded in this simulated session are used. If no supporting event is present, the engine returns no hypothesis rather than inventing evidence.",
  };
}

export function remediateIncident(
  state: DemoState,
  incidentId: string,
  actionId: string,
  mode: "dry-run" | "execute",
): { state: DemoState; result: RemediationResult } | undefined {
  const incident = state.incidents.find((item) => item.id === incidentId);
  if (!incident || !incident.causeType || !(incident.causeType in failureRules)) return undefined;
  if (incident.status === "resolved") throw new StateConflictError("This incident is already resolved.");
  const rule = failureRules[incident.causeType as FailureType];
  if (rule.actionId !== actionId) {
    throw new InvalidSimulationActionError("That remediation action does not match the recorded evidence.");
  }
  if (mode === "dry-run") {
    return {
      state,
      result: { status: "dry-run-complete",
        summary: `${rule.actionLabel} passed a dry-run check. No simulated state was changed.`,
        actionId, recoveryVerified: false, state },
    };
  }
  const now = new Date();
  const changed = {
    ...state,
    generatedAt: now,
    incidents: state.incidents.map((item) =>
      item.id === incidentId ? { ...item, status: "resolved" as const, resolvedAt: now } : item),
    containers: state.containers.map((container) => ({
      ...container,
      restarts: container.restarts + (
        rule.podStatus && rule.podStatus !== "CrashLoopBackOff" &&
        container.serviceId === rule.serviceIds[0] ? 1 : 0),
    })),
  };
  const next = appendTelemetry(projectHealth(changed));
  // Verification is scoped to the resolved incident; other failures may still be active.
  const recoveryVerified = next.incidents.find((item) => item.id === incidentId)?.status === "resolved";
  const remaining = next.incidents.filter((item) => item.status !== "resolved").length;
  next.logs = [
    addLog(next, "INFO", "remediation-simulator",
      `${rule.actionLabel} completed. ${remaining} other active simulated incident(s) remain.`,
      incidentId, { event: "remediation.simulated", actionId,
        recoveryVerified, remainingActiveIncidents: remaining, externalSystemsTouched: false }, next.generatedAt),
    ...state.logs,
  ].slice(0, MAX_HISTORY);
  return {
    state: next,
    result: {
      status: "simulated-recovery",
      summary: remaining
        ? `This incident was resolved. ${remaining} other simulated incident(s) still affect service health.`
        : "The simulated remediation completed and post-action health checks passed.",
      actionId, recoveryVerified: Boolean(recoveryVerified), state: next,
    },
  };
}

export function resetDemoState(environment: Environment): DemoState {
  return createBaselineState(environment);
}
