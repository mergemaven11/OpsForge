import { type ReactNode, createContext, useContext, useState } from 'react';
import { ClerkProvider, Show, SignIn, SignUp } from '@clerk/react';
import { shadcn } from '@clerk/themes';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Redirect, Route, Router as WouterRouter, Switch, useLocation } from 'wouter';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity, AlertTriangle, ArrowRight, Boxes, ChevronLeft, ChevronRight, CircleHelp, Cpu,
  Database, FileText, Gauge, GitBranch, Layers3, LifeBuoy, LockKeyhole,
  Network, RotateCcw, Search,
  ShieldCheck, TerminalSquare, Timer, Workflow, Zap, Github, Star, BookOpen,
} from 'lucide-react';
import {
  Environment, FailureInputFailureType, RemediationInputMode,
  type Environment as EnvironmentType, type FailureInputFailureType as FailureType,
  type DemoState, type Incident, type LogEntry, type MetricPoint,
  type Investigation,
  useAcknowledgeOpsforgeIncident, useGetOpsforgeDemoState,
  useGetOpsforgeIncidentInvestigation, useInjectOpsforgeFailure,
  useRemediateOpsforgeIncident, useResetOpsforgeDemo,
  getGetOpsforgeDemoStateQueryKey, getGetOpsforgeIncidentInvestigationQueryKey,
} from '@workspace/api-client-react';
import NotFound from '@/pages/not-found';

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim();
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
function stripBase(path: string): string {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: '#347d61', colorForeground: '#202b36', colorMutedForeground: '#69747c',
    colorDanger: '#bd5148', colorBackground: '#fbfaf5', colorInput: '#f4f1e8',
    colorInputForeground: '#202b36', colorNeutral: '#202b36', fontFamily: 'Manrope',
    borderRadius: '0.5rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[#fbfaf5] rounded-2xl w-[440px] max-w-full overflow-hidden',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#202b36] font-extrabold', headerSubtitle: 'text-[#69747c]',
    socialButtonsBlockButtonText: 'text-[#202b36]', formFieldLabel: 'text-[#202b36]',
    footerActionLink: 'text-[#347d61]', footerActionText: 'text-[#69747c]',
    dividerText: 'text-[#69747c]', identityPreviewEditButton: 'text-[#347d61]',
    formFieldSuccessText: 'text-[#347d61]', alertText: 'text-[#202b36]',
    logoBox: 'mb-2', logoImage: 'max-h-8', socialButtonsBlockButton: 'border-[#d8d2c5]',
    formButtonPrimary: 'bg-[#347d61] hover:bg-[#28654d]', formFieldInput: 'border-[#d8d2c5]',
    footerAction: 'text-[#69747c]', dividerLine: 'bg-[#ded9cf]', alert: 'border-[#bd5148]',
    otpCodeFieldInput: 'border-[#d8d2c5]', formFieldRow: 'mb-4', main: 'gap-5',
  },
};
const EnvironmentContext = createContext<{ environment: EnvironmentType; setEnvironment: (e: EnvironmentType) => void }>({
  environment: Environment.production, setEnvironment: () => undefined,
});

function useEnvironment() { return useContext(EnvironmentContext).environment; }
function useSimulation() { return useGetOpsforgeDemoState({ environment: useEnvironment() }); }
function fmt(value: string | Date | undefined, pattern = 'MMM d, HH:mm:ss') {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: pattern.includes('ss') ? '2-digit' : undefined, hour12: false }).format(date);
}
function dateMillis(value: string | Date) {
  return value instanceof Date ? value.getTime() : Date.parse(value);
}
function downloadFile(filename: string, contents: string, contentType: string) {
  const objectUrl = URL.createObjectURL(new Blob([contents], { type: contentType }));
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(objectUrl);
}
function downloadPostmortem(data: Investigation) {
  const { incident } = data;
  const report = [
    '# Simulated incident postmortem',
    '',
    '> Portfolio demonstration only. This report describes an isolated synthetic simulation, not a real incident or production system.',
    '',
    `- Incident: ${incident.id}`,
    `- Title: ${incident.title}`,
    `- Severity: ${incident.severity}`,
    `- Status: ${incident.status}`,
    `- Environment: ${incident.environment} (simulated)`,
    `- Opened: ${fmt(incident.openedAt)}`,
    `- Acknowledged: ${fmt(incident.acknowledgedAt ?? undefined)}`,
    `- Resolved: ${fmt(incident.resolvedAt ?? undefined)}`,
    `- Impacted services: ${incident.impactedServices.join(', ') || 'None recorded'}`,
    '',
    '## Summary',
    incident.summary,
    '',
    '## Evidence',
    ...(data.evidence.length
      ? data.evidence.map((item) => `- [${fmt(item.observedAt)}] ${item.source}: ${item.observation}`)
      : ['- No supporting evidence was recorded.']),
    '',
    '## Root-cause hypotheses',
    ...(data.hypotheses.length
      ? data.hypotheses.map((item) => `- ${item.rank}. ${item.cause} — ${pct(item.confidence)} rule-match score; evidence: ${item.evidenceIds.join(', ')}`)
      : ['- No hypothesis met the evidence rule.']),
    '',
    '## Diagnostic note',
    data.diagnosticNote,
    '',
    '## Supported simulated actions',
    ...(data.actions.length
      ? data.actions.map((action) => `- ${action.label}: ${action.description}`)
      : ['- No remediation action was returned.']),
    '',
  ].join('\n');
  downloadFile(`opsforge-postmortem-${incident.id}.md`, report, 'text/markdown;charset=utf-8');
}
function pct(value?: number, digits = 2) { return typeof value === 'number' ? `${value.toFixed(digits)}%` : '—'; }
function number(value?: number, digits = 0) { return typeof value === 'number' ? value.toFixed(digits) : '—'; }
function titleCase(value?: string | null) { return value ? value.replace(/[-_]/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()) : 'Unclassified'; }
function Brand() { return <Link href="/" className="brand"><span className="brand-mark"><Workflow size={18} strokeWidth={2.4} /></span>OPSFORGE</Link>; }

const repositoryUrl = 'https://github.com/mergemaven11/OpsForge';
function GitHubButton({ sidebar = false }: { sidebar?: boolean }) {
  const stars = useQuery({
    queryKey: ['opsforge-github-stars'],
    queryFn: async () => {
      const response = await fetch('https://api.github.com/repos/mergemaven11/OpsForge', { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('GitHub star count unavailable');
      const data: { stargazers_count?: unknown } = await response.json();
      if (typeof data.stargazers_count !== 'number' || !Number.isSafeInteger(data.stargazers_count) || data.stargazers_count < 0) throw new Error('Invalid star count');
      return data.stargazers_count;
    },
    staleTime: 300000, retry: false, refetchOnWindowFocus: false,
  });
  return <a href={repositoryUrl} target="_blank" rel="noopener noreferrer" className={sidebar ? 'nav-link' : 'button secondary small'} aria-label={stars.data === undefined ? 'View OpsForge on GitHub' : `View OpsForge on GitHub, ${stars.data} stars`} title={stars.data === undefined ? 'GitHub star count unavailable or loading' : `${stars.data} GitHub stars`} data-testid={sidebar ? 'github-sidebar' : 'github-header'}><Github size={16} /><span>GitHub <Star size={12} style={{ display: 'inline', verticalAlign: 'middle' }} /> {stars.data === undefined ? '—' : stars.data.toLocaleString()}</span></a>;
}
const documentation = [
  { id: 'getting-started', title: 'Getting started', paragraphs: ['OpsForge is an interactive cloud reliability and incident intelligence simulator. Open the demo, select an environment, and inspect the command center before injecting a supported failure. All infrastructure and outcomes are synthetic.', 'Use the environment selector to switch contexts. Your simulation is isolated to your browser session and environment. Reset restores the selected simulation to its healthy baseline.'] },
  { id: 'incidents', title: 'Incident management', paragraphs: ['Inject a supported failure from the command center, then open Incidents and select the resulting record. Review severity, impacted services, evidence and ranked root-cause hypotheses. Acknowledge the incident before attempting recovery.', 'Choose a supported remediation and preview it with a dry run. Inspect the result before confirming simulated execution. Verify the resulting incident status and service health, then download the postmortem. Diagnostic confidence is a rule-match score, not a statistical probability.'] },
  { id: 'containers', title: 'Containers and service health', paragraphs: ['Open Containers to inspect the simulated container inventory and status. Compare container symptoms with service health and incident evidence in the command center. OpsForge does not connect to Docker hosts or Kubernetes clusters.'] },
  { id: 'logs', title: 'Structured logs', paragraphs: ['Open Structured logs to inspect recorded simulation events. Use the available filters to narrow the evidence and download filtered logs. Correlate timestamps and services with the incident investigation; a log entry alone does not establish root cause.'] },
  { id: 'runbooks', title: 'Runbooks and remediation', paragraphs: ['Open Runbooks to review supported recovery guidance. Incident investigations expose the actions available for that failure. Dry runs preview simulated changes without executing them. Arbitrary shell commands and live infrastructure actions are not supported.'] },
  { id: 'reliability', title: 'Reliability indicators', paragraphs: ['Open Reliability to review illustrative availability, latency and error-budget indicators. These values describe the simulation only, not real production service levels or contractual SLAs. Missing data should not be interpreted as healthy service.'] },
  { id: 'api', title: 'API reference', paragraphs: ['The Express API uses session cookies and environment-scoped simulation state. Requests and responses follow the OpenAPI contract. Use the generated client or consult the contract for required fields and validation. The browser-only deployment may not expose a live API.'] },
  { id: 'security', title: 'Security and privacy', paragraphs: ['The hosted API uses signed HTTP-only session cookies and PostgreSQL snapshots. Simulated changes are scoped to the session and environment. Optional Clerk authentication does not currently provide application-level role-based access control. Never enter production credentials or sensitive incident data.'] },
  { id: 'troubleshooting', title: 'Troubleshooting', paragraphs: ['If the simulation cannot load, retry the connection and verify the selected environment. If a remediation is unavailable, review the incident evidence and supported actions. Reset only when you are ready to discard the current simulated state.', 'Static deployments can use a browser-only fallback; server persistence is not guaranteed in that mode. Documentation remains available independently of the simulation API. Report reproducible issues through the public repository.'] },
];
function Documentation() {
  return <div className="landing"><nav className="landing-nav"><Brand /><div className="landing-links" style={{ flexWrap: 'wrap' }}><Link href="/docs">Docs</Link><GitHubButton /><Link href="/workspace" className="button small">Open demo <ArrowRight size={13} /></Link></div></nav>
    <main className="page" style={{ maxWidth: 1000, margin: '0 auto', padding: '24px 16px', color: 'inherit' }}>
      <PageHeader kicker="RESOURCES / USER GUIDE" title="OpsForge documentation" description="Learn how to investigate incidents, interpret evidence and verify simulated recovery." />
      <section className="panel" style={{ padding: 20, marginTop: 16, marginBottom: 16 }}><div className="eyebrow">PUBLIC BETA</div><h2>OpsForge Public Beta — Full app coming soon.</h2><p style={{ lineHeight: 1.7, marginTop: 12 }}>OpsForge is still being fully built. We wanted to share its magic now, so you can explore the working simulated incident response experience today and see where the project is headed. More capabilities, polish, tests, and documentation are on the way. Features on the roadmap are not yet complete unless explicitly verified.</p><a href={repositoryUrl + '/blob/main/ROADMAP.md'} target="_blank" rel="noopener noreferrer">Explore the full roadmap</a></section>
      <div className="callout">SIMULATION ONLY · No live infrastructure is connected.</div>
      <nav aria-label="Documentation contents" className="panel" style={{ padding: 20, marginTop: 16 }}><h2>On this page</h2><ul style={{ paddingLeft: 24 }}>{documentation.map(section => <li key={section.id} style={{ margin: '8px 0' }}><a href={'#' + section.id}>{section.title}</a></li>)}</ul></nav>
      {documentation.map(section => <section key={section.id} id={section.id} className="panel" style={{ padding: 20, marginTop: 16, scrollMarginTop: 20 }}><h2>{section.title}</h2>{section.paragraphs.map(paragraph => <p key={paragraph} style={{ lineHeight: 1.7, marginTop: 12 }}>{paragraph}</p>)}{section.id === 'api' && <><ul style={{ paddingLeft: 20, overflowWrap: 'anywhere' }}>{['GET /api/opsforge/demo/state?environment=production','POST /api/opsforge/demo/failures','GET /api/opsforge/incidents/{incidentId}/investigation','POST /api/opsforge/incidents/{incidentId}/acknowledge','POST /api/opsforge/incidents/{incidentId}/remediate','POST /api/opsforge/demo/reset'].map(endpoint => <li key={endpoint}><code>{endpoint}</code></li>)}</ul><a href={repositoryUrl + '/blob/main/lib/api-spec/openapi.yaml'} target="_blank" rel="noopener noreferrer">Read the OpenAPI contract</a></>}</section>)}
      <section className="panel" style={{ padding: 20, marginTop: 16 }}><h2>Developer resources</h2><p><a href={repositoryUrl + '/blob/main/README.md'}>Installation and deployment guide</a> · <a href={repositoryUrl + '/blob/main/ROADMAP.md'}>Roadmap</a> · <a href={repositoryUrl + '/issues'}>Report an issue</a></p></section>
    </main></div>;
}

const navGroups = [
  { label: 'OPERATE', items: [
    { href: '/workspace', label: 'Command center', icon: Gauge },
    { href: '/incidents', label: 'Incidents', icon: AlertTriangle },
    { href: '/containers', label: 'Containers', icon: Boxes },
    { href: '/logs', label: 'Structured logs', icon: TerminalSquare },
  ] },
  { label: 'KUBERNETES', items: [{ href: '/kubernetes', label: 'Cluster overview', icon: Network }] },
  { label: 'UNDERSTAND', items: [
    { href: '/runbooks', label: 'Runbooks', icon: FileText },
    { href: '/reliability', label: 'Reliability', icon: Activity },
    { href: '/architecture', label: 'Architecture', icon: GitBranch },
  ] },
];
function Shell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const { environment, setEnvironment } = useContext(EnvironmentContext);
  const simulation = useSimulation();
  const activeIncidents = simulation.data?.incidents.filter((incident) => incident.status !== 'resolved').length ?? '—';
  return <div className={`shell${collapsed ? ' is-collapsed' : ''}`}>
    <aside className="sidebar">
      <Brand />
      <nav>{navGroups.map((group) => <div key={group.label}>
        <div className="nav-label">{group.label}</div>
        {group.items.map((item) => {
          const Icon = item.icon;
          const active = location === item.href || (item.href === '/incidents' && location.startsWith('/incidents/'));
          return <Link key={item.href} href={item.href} className={`nav-link${active ? ' active' : ''}`} data-testid={`link-nav-${item.label.toLowerCase().replaceAll(' ', '-')}`}><Icon /><span>{item.label}</span></Link>;
        })}
      </div>)}<div><div className="nav-label">RESOURCES</div><Link href="/docs" className="nav-link" aria-label="Documentation"><BookOpen /><span>Documentation</span></Link><GitHubButton sidebar /></div></nav>
      <div className="side-bottom"><Link href="/architecture" className="nav-link"><CircleHelp /><span>About this demo</span></Link>
        <div className="session-box"><div className="tiny">RECRUITER SESSION</div><strong>Isolated simulation</strong><div className="tiny">State is scoped to this browser session.</div></div>
      </div>
    </aside>
    <div className="main-area">
      <header className="topbar"><div className="topbar-left">
        <button className="sidebar-toggle" type="button" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} data-testid="button-toggle-sidebar">{collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}</button>
        <div className="crumb"><span>OPSFORGE</span><ChevronRight size={12} /><span>{location.split('/')[1]?.replace('-', ' ') || 'overview'}</span></div>
      </div>
        <div className="top-actions"><Link href="/incidents" className="incident-notice" aria-label={typeof activeIncidents === "number" ? `${activeIncidents} active simulated incidents` : "Incident count unavailable"} data-testid="link-incident-notice"><AlertTriangle size={14} /><span>Incidents</span><b>{activeIncidents}</b></Link><span className="sim-tag">Simulation data</span>
          <select aria-label="Select simulation environment" data-testid="select-environment" className="env-select" value={environment} onChange={(e) => setEnvironment(e.target.value as EnvironmentType)}>
            {Object.values(Environment).map((env) => <option key={env} value={env}>{env.toUpperCase()}</option>)}
          </select>
        </div>
      </header>{children}
    </div>
  </div>;
}
function LoadingState() { return <div className="panel loading" aria-label="Loading simulation data"><div className="skeleton" style={{ width: '42%' }} /><div className="skeleton" style={{ width: '86%' }} /><div className="skeleton" style={{ width: '68%' }} /></div>; }
function ErrorState({ retry }: { retry: () => void }) { return <div className="panel empty"><strong>Simulation state unavailable</strong>Could not load the current session. <button className="button secondary small" onClick={retry} data-testid="button-retry">Retry connection</button></div>; }
function Empty({ title, children }: { title: string; children?: ReactNode }) { return <div className="empty"><strong>{title}</strong>{children}</div>; }
function StatePage({ children }: { children: (state: DemoState) => ReactNode }) {
  const query = useSimulation();
  if (query.isLoading) return <main className="page"><LoadingState /><div className="skeleton" style={{ width: '100%', height: 115, marginTop: 14 }} /></main>;
  if (query.isError) return <main className="page"><ErrorState retry={() => void query.refetch()} /></main>;
  if (!query.data) return <main className="page"><Empty title="No simulation state returned">Try refreshing this session.</Empty></main>;
  return <main className="page">{children(query.data)}</main>;
}
function PageHeader({ kicker, title, description, action }: { kicker: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-head"><div><div className="eyebrow">{kicker}</div><h1>{title}</h1><p className="subhead">{description}</p></div>{action}</div>;
}
function Status({ value }: { value: string }) { return <span className={`status ${value.toLowerCase()}`}>{value.replaceAll('-', ' ')}</span>; }
function MetricCard({ label, value, meta, icon: Icon }: { label: string; value: string; meta: string; icon: typeof Activity }) {
  return <div className="panel metric-card"><div className="metric-label">{label}</div><div className="metric-value">{value}</div><div className="metric-meta">{meta}</div><Icon size={17} style={{ position: 'absolute', right: 17, top: 16, color: 'hsl(var(--primary))' }} /></div>;
}
function TrendChart({ metrics, title, field, colorLabel }: { metrics: MetricPoint[]; title: string; field: keyof MetricPoint; colorLabel?: string }) {
  const data = metrics.map((metric) => ({
    ...metric,
    time: new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', hour12: false }).format(
      new Date(String(metric.timestamp)),
    ),
    value: Number(metric[field]),
  })).filter((point) => Number.isFinite(point.value));
  return <section className="panel"><div className="panel-title"><h2>{title}</h2><span>{colorLabel || 'SIMULATED · RECENT WINDOW'}</span></div>
    {data.length ? <div className="chart" role="img" aria-label={`${title} simulation trend`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 10, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 5" />
          <XAxis dataKey="time" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 9 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 9 }} axisLine={false} tickLine={false} width={34} />
          <Tooltip contentStyle={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', borderRadius: 6, fontSize: 11 }} />
          <Area type="monotone" dataKey="value" name={title} stroke="hsl(var(--primary))" fill="hsl(var(--primary) / .12)" strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div> : <Empty title="No metric samples available" />}
  </section>;
}
function IncidentList({ incidents, limit }: { incidents: Incident[]; limit?: number }) {
  const rows = [...incidents].sort((a, b) => dateMillis(b.openedAt) - dateMillis(a.openedAt)).slice(0, limit);
  return rows.length ? <div>{rows.map((incident) => <Link href={`/incidents/${encodeURIComponent(incident.id)}`} className="incident-item" key={incident.id} data-testid={`link-incident-${incident.id}`}>
    <span className={`severity ${incident.severity}`}>{incident.severity}</span><div className="incident-copy"><strong>{incident.title}</strong><span>{fmt(incident.openedAt)} · {incident.impactedServices.join(', ') || 'No impacted services'}</span></div><Status value={incident.status} /><ChevronRight size={15} />
  </Link>)}</div> : <Empty title="No incidents in this simulation">The selected environment has no incident records.</Empty>;
}
function PageIntro({ state, note }: { state: DemoState; note?: string }) { return <div className="callout" style={{ marginBottom: 16 }}><strong>SIMULATION ONLY</strong> · {note || state.simulationLabel} · Generated {fmt(state.generatedAt)}. No live infrastructure is connected.</div>; }

function Landing() {
  if (!clerkPubKey) return <LandingPage />;
  return <><Show when="signed-in"><Redirect to="/workspace" /></Show><Show when="signed-out"><LandingPage /></Show></>;
}
function LandingPage() {
  return <div className="landing">
    <nav className="landing-nav"><Brand /><div className="landing-links" style={{ flexWrap: 'wrap' }}><Link href="/architecture">Architecture</Link><Link href="/docs" className="button secondary small"><BookOpen size={15} /> Docs</Link><GitHubButton />{clerkPubKey ? <><Link href="/sign-in">Sign in</Link><Link href="/sign-up" className="button small">Create account <ArrowRight size={13} /></Link></> : <Link href="/workspace" className="button small">Open demo <ArrowRight size={13} /></Link>}</div></nav>
    <section className="hero"><div><div className="hero-kicker">Reliability engineering, made inspectable</div><h1>Failure is a <em>signal.</em><br />Recovery is a craft.</h1><p>Step into an evidence-backed incident desk. Trigger a deterministic failure, trace the signal, and confirm a recovery — all inside an isolated simulation built for engineering conversations.</p>
      <div className="hero-actions"><Link href="/workspace" className="button">Launch recruiter demo <ArrowRight size={15} /></Link><Link href="/architecture" className="button secondary">Explore the system</Link></div>
      <div style={{ marginTop: 19, color: '#899991', font: '10px var(--app-font-mono)' }}>NO SIGN-IN REQUIRED · NO LIVE INFRASTRUCTURE</div>
    </div><div className="hero-visual" aria-label="Illustrative simulation command center">
      <div className="visual-top"><span>SESSION / ORBIT-7D2A</span><span>SIMULATED ENVIRONMENT</span></div>
      <div className="visual-stat"><div><small>STATE</small><b>Isolated</b></div><div><small>TRACE</small><b>Correlated</b></div><div><small>RECOVERY</small><b>Verified</b></div></div>
      <div className="spark"><svg viewBox="0 0 420 120" preserveAspectRatio="none"><polyline points="0,79 32,74 57,80 84,55 110,61 138,58 163,72 190,68 214,38 238,45 266,35 294,54 324,47 350,26 378,33 402,17 420,21" /></svg></div>
      <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 12, color: '#84958d', font: '9px var(--app-font-mono)' }}><span>14:02:00</span><span>14:03:00</span><span>14:04:00</span><span>14:05:00</span></div>
      <div className="visual-alert"><b>SIMULATED FAILURE PATH</b><span>Injection → evidence correlation → confirmed recovery</span></div>
    </div></section>
    <div className="landing-band">DETERMINISTIC FAILURE MODES &nbsp; / &nbsp; EVIDENCE-CORRELATED RCA &nbsp; / &nbsp; CONFIRMED REMEDIATION</div>
    <section className="landing-section feature-row"><div><div className="hero-kicker">An incident, end to end</div><h2>Move from symptom to verified recovery.</h2><p>OpsForge is a portfolio you can operate, not just read. The simulation state changes in response to your choices and the evidence stays connected to the outcome.</p><Link href="/workspace" className="button" style={{ marginTop: 7 }}>Enter the incident desk <ArrowRight size={14} /></Link></div>
      <div className="feature-list"><div className="feature"><span className="feature-num">01</span><div><b>Inject a known failure</b><span>Choose from supported deterministic failure modes. Each recruiter session is isolated.</span></div></div><div className="feature"><span className="feature-num">02</span><div><b>Follow the evidence</b><span>Correlated logs, service impact, and ranked hypotheses explain the failure chain.</span></div></div><div className="feature"><span className="feature-num">03</span><div><b>Confirm a recovery</b><span>Run a supported remediation explicitly. The simulation verifies recovery in its returned state.</span></div></div></div>
    </section>
    <section className="landing-section" style={{ borderTop: '1px solid #394846', borderBottom: '1px solid #394846' }}><div className="hero-kicker">Clear boundaries, by design</div><h2>A realistic desk. A deliberately simulated system.</h2><p>Every metric, service, container, incident, log, and recovery shown in OpsForge is generated for this demonstration. There are no cloud credentials, operational integrations, or recruiter-facing controls that touch production.</p><div className="diagram" style={{ justifyContent: 'flex-start', paddingLeft: 0 }}><div className="diagram-node" style={{ background: '#263638', borderColor: '#51635e', color: '#e7eee7' }}><b>Recruiter session</b>Isolated state</div><ArrowRight className="diagram-arrow" /><div className="diagram-node" style={{ background: '#263638', borderColor: '#51635e', color: '#e7eee7' }}><b>OpsForge API</b>Deterministic transitions</div><ArrowRight className="diagram-arrow" /><div className="diagram-node" style={{ background: '#263638', borderColor: '#51635e', color: '#e7eee7' }}><b>Simulated topology</b>No live systems</div></div></section>
    <footer className="landing-footer"><span>OPSFORGE · INCIDENT INTELLIGENCE PORTFOLIO</span><span>BUILT TO MAKE THE FAILURE PATH LEGIBLE</span></footer>
  </div>;
}

function Workspace() {
  const inject = useInjectOpsforgeFailure();
  const reset = useResetOpsforgeDemo();
  const client = useQueryClient();
  const environment = useEnvironment();
  const [failureType, setFailureType] = useState<FailureType>(FailureInputFailureType['database-exhaustion']);
  const query = useSimulation();
  const refresh = () => client.invalidateQueries({ queryKey: getGetOpsforgeDemoStateQueryKey({ environment }) });
  return <StatePage>{(state) => {
    const latest = state.metrics[state.metrics.length - 1];
    return <>
      <PageHeader kicker="OPS / 01 — command center" title="Simulation command center" description="A focused view of simulated service health, incident pressure, and recent telemetry." action={<button className="button secondary" disabled={reset.isPending} onClick={() => { if (window.confirm(`Reset the ${environment} simulation to its healthy baseline?`)) reset.mutate({ data: { environment } }, { onSuccess: refresh }); }} data-testid="button-reset-simulation"><RotateCcw size={14} />{reset.isPending ? 'Resetting…' : 'Reset simulation'}</button>} />
      <PageIntro state={state} />
      {query.isFetching && <div className="mono" style={{ fontSize: 10, color: 'hsl(var(--muted-foreground))', margin: '0 0 10px' }}>Refreshing simulated state…</div>}
      <div className="metric-grid">
        <MetricCard label="Availability" value={pct(latest?.availability)} meta="Current simulation sample" icon={ShieldCheck} />
        <MetricCard label="Latency" value={`${number(latest?.latencyMs)} ms`} meta="Current simulation sample" icon={Timer} />
        <MetricCard label="CPU utilization" value={pct(latest?.cpu)} meta="Current simulation sample" icon={Cpu} />
        <MetricCard label="Open incidents" value={`${state.incidents.filter((i) => i.status !== 'resolved').length}`} meta="In this isolated environment" icon={AlertTriangle} />
      </div>
      <div className="two-col">
        <TrendChart metrics={state.metrics} field="latencyMs" title="Latency signal" />
        <section className="panel"><div className="panel-title"><h2>Service topology</h2><span>{state.services.length} SIMULATED SERVICES</span></div>
          {state.services.length ? state.services.map((s) => <div key={s.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '13px 17px', borderBottom: '1px solid hsl(var(--border))' }}><div><strong style={{ fontSize: 11 }}>{s.name}</strong><div className="metric-meta" style={{ marginTop: 4 }}>{s.region} · {s.dependencies.length} dependencies</div></div><div style={{ textAlign: 'right' }}><Status value={s.status} /><div className="metric-meta" style={{ marginTop: 5 }}>{number(s.latencyMs)} ms · {pct(s.availability)}</div></div></div>) : <Empty title="No services returned" />}</section>
      </div>
      <div className="two-col" style={{ marginTop: 15 }}>
        <TrendChart metrics={state.metrics} field="cpu" title="CPU utilization" colorLabel="SIMULATED · CPU" />
        <TrendChart metrics={state.metrics} field="memory" title="Memory utilization" colorLabel="SIMULATED · MEMORY" />
      </div>
      <div className="two-col" style={{ marginTop: 15 }}>
        <TrendChart metrics={state.metrics} field="networkInMbps" title="Network ingress" colorLabel="SIMULATED · MBPS" />
        <TrendChart metrics={state.metrics} field="networkOutMbps" title="Network egress" colorLabel="SIMULATED · MBPS" />
      </div>
      <div style={{ marginTop: 15 }} className="two-col">
        <section className="panel"><div className="panel-title"><h2>Incident queue</h2><Link href="/incidents" className="eyebrow">VIEW ALL <ArrowRight size={12} /></Link></div><IncidentList incidents={state.incidents} limit={4} /></section>
        <section className="panel"><div className="panel-title"><h2>Inject a deterministic failure</h2><span>SUPPORTED SIMULATION</span></div><div style={{ padding: 17 }}>
          <p className="subhead" style={{ marginBottom: 13 }}>This changes only the current demo session. The resulting state and evidence are returned by the simulation API.</p>
          <select aria-label="Failure mode" className="filter-select" style={{ width: '100%', marginBottom: 10 }} value={failureType} onChange={(e) => setFailureType(e.target.value as FailureType)} data-testid="select-failure-type">
            {Object.values(FailureInputFailureType).map((type) => <option key={type} value={type}>{titleCase(type)}</option>)}
          </select>
          <button className="button danger" disabled={inject.isPending} onClick={() => inject.mutate({ data: { environment, failureType } }, { onSuccess: refresh })} data-testid="button-inject-failure"><Zap size={14} />{inject.isPending ? 'Injecting…' : 'Inject simulated failure'}</button>
          {inject.isError && <p role="alert" className="metric-meta" style={{ color: 'hsl(var(--destructive))', marginTop: 9 }}>{state.incidents.some(incident => incident.status !== 'resolved' && incident.causeType === failureType) ? 'This failure is already active. Resolve that incident before injecting it again.' : state.incidents.filter(incident => incident.status !== 'resolved').length >= 4 ? 'The simulation supports four active incidents. Resolve one before injecting another.' : 'Failure injection failed. Check the simulation connection and try again.'}</p>}
          {inject.isSuccess && <p className="metric-meta" style={{ marginTop: 9 }}>Simulation state updated and evidence is being correlated.</p>}
        </div></section>
      </div>
      <div style={{ marginTop: 15 }}><section className="panel"><div className="panel-title"><h2>Recent structured signals</h2><Link href="/logs" className="eyebrow">OPEN LOG EXPLORER <ArrowRight size={12} /></Link></div><LogRows logs={state.logs.slice(0, 5)} /></section></div>
    </>;
  }}</StatePage>;
}
function Incidents() {
  const [status, setStatus] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [search, setSearch] = useState('');
  return <StatePage>{(state) => {
    const rows = state.incidents.filter((i) => (status === 'all' || i.status === status) && (severity === 'all' || i.severity === severity) && `${i.title} ${i.summary} ${i.impactedServices.join(' ')}`.toLowerCase().includes(search.toLowerCase()));
    return <>
      <PageHeader kicker="OPS / 02 — event response" title="Incident queue" description="Simulated incidents, their service impact, and current response state." />
      <PageIntro state={state} />
      <section className="panel"><div className="panel-title"><h2>Incident records <span className="badge" style={{ marginLeft: 8 }}>{rows.length} MATCHING</span></h2><div className="filters"><label style={{ position: 'relative' }}><Search size={13} style={{ position: 'absolute', top: 11, left: 10, color: 'hsl(var(--muted-foreground))' }} /><input className="filter-input" style={{ paddingLeft: 30 }} placeholder="Search incidents…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search incidents" data-testid="input-search-incidents" /></label>
        <select className="filter-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter incident status" data-testid="filter-incident-status"><option value="all">All statuses</option>{['active', 'acknowledged', 'resolved'].map((s) => <option key={s}>{s}</option>)}</select>
        <select className="filter-select" value={severity} onChange={(e) => setSeverity(e.target.value)} aria-label="Filter incident severity" data-testid="filter-incident-severity"><option value="all">All severities</option>{['P1', 'P2', 'P3', 'P4'].map((s) => <option key={s}>{s}</option>)}</select>
      </div></div><IncidentList incidents={rows} /></section>
      <p className="metric-meta" style={{ marginTop: 12 }}>Incident data is generated by the current simulation. No alerting system is connected.</p>
    </>;
  }}</StatePage>;
}
function IncidentDetail({ incidentId }: { incidentId?: string }) {
  const incidentKey = decodeURIComponent(incidentId || '');
  const investigation = useGetOpsforgeIncidentInvestigation(incidentKey, { query: { queryKey: getGetOpsforgeIncidentInvestigationQueryKey(incidentKey), enabled: !!incidentKey } });
  const acknowledge = useAcknowledgeOpsforgeIncident();
  const remediate = useRemediateOpsforgeIncident();
  const client = useQueryClient();
  const environment = useEnvironment();
  const refresh = () => {
    void client.invalidateQueries({ queryKey: getGetOpsforgeDemoStateQueryKey({ environment }) });
    void client.invalidateQueries({ queryKey: getGetOpsforgeIncidentInvestigationQueryKey(incidentKey) });
  };
  if (investigation.isLoading) return <main className="page"><LoadingState /></main>;
  if (investigation.isError || !investigation.data) return <main className="page"><PageHeader kicker="OPS / INCIDENT DETAIL" title="Investigation unavailable" description="This simulated incident could not be loaded." /><ErrorState retry={() => void investigation.refetch()} /><Link href="/incidents" className="button secondary" style={{ marginTop: 14 }}>Back to incidents</Link></main>;
  const data = investigation.data;
  const incident = data.incident;
  return <main className="page">
    <PageHeader kicker={`OPS / INCIDENT / ${incident.severity}`} title={incident.title} description={incident.summary} action={<div className="filters"><button className="button secondary small" onClick={() => downloadPostmortem(data)} data-testid="button-download-postmortem"><FileText size={13} />Download postmortem</button><Link href="/incidents" className="button secondary small">← All incidents</Link></div>} />
    <div className="callout" style={{ marginBottom: 16 }}><strong>SIMULATED INCIDENT</strong> · {titleCase(incident.environment)} · Every observation and remediation below belongs to the current isolated demo.</div>
    <div className="two-col">
      <div>
        <section className="panel"><div className="panel-title"><h2>Incident record</h2><Status value={incident.status} /></div>
          <div style={{ padding: 18, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
            <div><div className="metric-label">OPENED</div><div style={{ fontSize: 11, marginTop: 6 }}>{fmt(incident.openedAt)}</div></div>
            <div><div className="metric-label">ACKNOWLEDGED</div><div style={{ fontSize: 11, marginTop: 6 }}>{fmt(incident.acknowledgedAt || undefined)}</div></div>
            <div><div className="metric-label">IMPACTED SERVICES</div><div style={{ fontSize: 11, marginTop: 6 }}>{incident.impactedServices.join(', ') || 'None reported'}</div></div>
            <div><div className="metric-label">CAUSE TYPE</div><div style={{ fontSize: 11, marginTop: 6 }}>{titleCase(incident.causeType)}</div></div>
          </div>
          <div style={{ padding: '0 18px 18px', display: 'flex', gap: 8 }}>
            {incident.status === 'active' && <button className="button" disabled={acknowledge.isPending} onClick={() => acknowledge.mutate({ incidentId: incident.id }, { onSuccess: refresh })} data-testid="button-acknowledge">{acknowledge.isPending ? 'Acknowledging…' : 'Acknowledge incident'}</button>}
            {acknowledge.isError && <span className="metric-meta" role="alert">Could not acknowledge. Retry.</span>}
            {incident.status === 'resolved' && <span className="status resolved">Recovery marked resolved</span>}
          </div>
        </section>
        <section className="panel" style={{ marginTop: 15 }}><div className="panel-title"><h2>Event timeline</h2><span>SIMULATION EVENTS</span></div><div className="timeline">
          {[{ time: incident.openedAt, text: incident.summary }, ...(incident.acknowledgedAt ? [{ time: incident.acknowledgedAt, text: 'Incident acknowledged in the simulation.' }] : []), ...(incident.resolvedAt ? [{ time: incident.resolvedAt, text: 'Simulated recovery completed and state updated.' }] : []), ...data.evidence.map((e) => ({ time: e.observedAt, text: `${e.source}: ${e.observation}` }))].sort((a, b) => dateMillis(a.time) - dateMillis(b.time)).map((event, i) => <div className="timeline-row" key={`${event.time}-${i}`}><div className="timeline-time">{fmt(event.time)}</div><div className="timeline-dot" /><div className="timeline-text">{event.text}</div></div>)}
        </div></section>
      </div>
      <div>
        <section className="panel"><div className="panel-title"><h2>Ranked root-cause analysis</h2><span>EVIDENCE-BACKED</span></div>
          <div style={{ padding: 17 }}>{data.hypotheses.length ? data.hypotheses.map((h) => <div key={h.rank} style={{ padding: '0 0 15px', marginBottom: 15, borderBottom: '1px solid hsl(var(--border))' }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 9 }}><strong style={{ fontSize: 11 }}>{h.rank}. {h.cause}</strong><span className="mono" style={{ color: 'hsl(var(--primary))', fontSize: 10 }}>{pct(h.confidence)}</span></div><p className="metric-meta" style={{ lineHeight: 1.6, margin: '7px 0' }}>{h.explanation}</p><div className="filters">{h.evidenceIds.map((id) => <span className="badge" key={id}>EVIDENCE {id}</span>)}</div></div>) : <Empty title="No ranked hypotheses returned" />}
          <div className="callout">{data.diagnosticNote}</div></div>
        </section>
        <section className="panel" style={{ marginTop: 15 }}><div className="panel-title"><h2>Confirmed remediation</h2><span>REQUIRES EXPLICIT APPROVAL</span></div>
          <div style={{ padding: 17 }}>{data.actions.length ? data.actions.map((action) => <div key={action.id} style={{ borderBottom: '1px solid hsl(var(--border))', padding: '0 0 14px', marginBottom: 14 }}>
            <strong style={{ fontSize: 11 }}>{action.label}</strong><p className="metric-meta" style={{ lineHeight: 1.6, margin: '5px 0 10px' }}>{action.description}</p>
            <div className="filters"><button className="button secondary small" disabled={remediate.isPending} onClick={() => { if (window.confirm(`Run dry-run for “${action.label}”? This will not execute a recovery.`)) remediate.mutate({ incidentId: incident.id, data: { actionId: action.id, mode: RemediationInputMode['dry-run'] } }, { onSuccess: refresh }); }} data-testid={`button-dry-run-${action.id}`}>Dry run</button>
              {action.mode === RemediationInputMode.execute ? <button className="button small" disabled={remediate.isPending || incident.status === 'resolved'} onClick={() => { if (window.confirm(`Confirm simulated remediation: “${action.label}”? This changes only the isolated simulation.`)) remediate.mutate({ incidentId: incident.id, data: { actionId: action.id, mode: RemediationInputMode.execute } }, { onSuccess: refresh }); }} data-testid={`button-remediate-${action.id}`}>{remediate.isPending ? 'Applying…' : 'Confirm recovery'}</button> : <button className="button small" disabled title="This action is not supported for execution by the simulation." data-testid={`button-remediate-disabled-${action.id}`}>Execution unsupported</button>}
            </div></div>) : <Empty title="No supported actions" />}
            {remediate.isError && <p role="alert" className="metric-meta" style={{ color: 'hsl(var(--destructive))' }}>Remediation request failed. No successful recovery is claimed.</p>}
            {remediate.data && <div className="callout" style={{ borderColor: remediate.data.recoveryVerified ? 'hsl(var(--primary))' : 'hsl(var(--accent))' }}><strong>{remediate.data.recoveryVerified ? 'RECOVERY VERIFIED BY SIMULATION' : 'DRY RUN COMPLETE'}</strong><br />{remediate.data.summary}</div>}
          </div>
        </section>
      </div>
    </div>
  </main>;
}
function Kubernetes() {
  const [namespace, setNamespace] = useState('all');
  return <StatePage>{state => {
    const namespaces = [...new Set(state.containers.map(c => c.namespace))].sort();
    const pods = state.containers.filter(c => namespace === 'all' || c.namespace === namespace);
    const clusters = [...new Set(pods.map(c => c.cluster))];
    const unhealthy = pods.filter(c => c.podStatus.toLowerCase() !== 'running');
    const serviceIds = new Set(pods.map(c => c.serviceId));
    const services = state.services.filter(service => serviceIds.has(service.id));
    const active = state.incidents.filter(i => i.status !== 'resolved');
    const exportSnapshot = () => {
      const data = { schemaVersion: 1, simulation: true, exportedAt: new Date().toISOString(), namespace, clusters, workloads: pods, services };
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = 'opsforge-kubernetes-simulation.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    return <><PageHeader kicker="KUBERNETES / PUBLIC BETA" title="Kubernetes cluster overview" description="Explore simulated cluster workloads and their service health using the same state as the command center." action={<button className="button secondary small" onClick={exportSnapshot}>Export inventory JSON</button>} />
      <PageIntro state={state} note="Synthetic inventory only. No Kubernetes API or live cluster is connected. Node and deployment objects are planned." />
      <div className="metric-grid"><MetricCard label="Clusters" value={String(clusters.length)} meta="Observed workload clusters" icon={Network}/><MetricCard label="Workloads" value={String(pods.length)} meta="Selected namespace" icon={Boxes}/><MetricCard label="Non-running workloads" value={String(unhealthy.length)} meta="Current pod status" icon={AlertTriangle}/><MetricCard label="Open incidents" value={String(active.length)} meta="Current environment, all namespaces" icon={Activity}/></div>
      <section className="panel"><div className="panel-title"><h2>Workload inventory</h2><label>Namespace <select className="filter-select" value={namespace} onChange={e => setNamespace(e.target.value)}><option value="all">All namespaces</option>{namespaces.map(n => <option key={n}>{n}</option>)}</select></label></div>
      {pods.length ? <div className="table-wrap"><table><thead><tr><th>Pod</th><th>Cluster</th><th>Namespace</th><th>Status</th><th>Restarts</th><th>CPU</th><th>Memory</th><th>Service</th></tr></thead><tbody>{pods.map(c => <tr key={c.id}><td>{c.name}</td><td>{c.cluster}</td><td>{c.namespace}</td><td><Status value={c.podStatus}/></td><td>{c.restarts}</td><td>{pct(c.cpuPercent,1)}</td><td>{pct(c.memoryPercent,1)}</td><td>{c.serviceId}</td></tr>)}</tbody></table></div> : <Empty title="No workloads in this selection"/>}</section>
      <section className="panel" style={{marginTop:15}}><div className="panel-title"><h2>Associated service health</h2><Link href="/incidents">Investigate incidents</Link></div>{services.length ? <div className="table-wrap"><table><thead><tr><th>Service</th><th>Status</th><th>Latency</th><th>Availability</th></tr></thead><tbody>{services.map(service => <tr key={service.id}><td>{service.name}</td><td><Status value={service.status}/></td><td>{number(service.latencyMs)} ms</td><td>{pct(service.availability)}</td></tr>)}</tbody></table></div> : <Empty title="No associated services"/>}</section>
      <div style={{marginTop:15}}><TrendChart metrics={state.metrics} field="availability" title="Environment availability" colorLabel="SIMULATED · ALL NAMESPACES"/></div>
      <section className="panel" style={{marginTop:15}}><div className="panel-title"><h2>Environment incidents</h2><Link href="/workspace">Inject simulated failure</Link></div><IncidentList incidents={active}/></section>
    </>;
  }}</StatePage>;
}

function Containers() {
  const [search, setSearch] = useState('');
  const [podStatus, setPodStatus] = useState('all');
  return <StatePage>{(state) => {
    const rows = state.containers.filter((c) => (podStatus === 'all' || c.podStatus === podStatus) && `${c.name} ${c.cluster} ${c.namespace} ${c.image} ${c.serviceId}`.toLowerCase().includes(search.toLowerCase()));
    return <><PageHeader kicker="OPS / 03 — workload state" title="Containers" description="Pod and resource observations returned by the simulated cluster model." /><PageIntro state={state} note="Cluster and pod status are simulated telemetry, not a connected Kubernetes control plane." />
      <section className="panel"><div className="panel-title"><h2>Simulated workloads <span className="badge" style={{ marginLeft: 8 }}>{rows.length} / {state.containers.length}</span></h2><div className="filters"><input className="filter-input" placeholder="Filter name, image, namespace…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search containers" data-testid="input-search-containers" /><select className="filter-select" value={podStatus} onChange={(e) => setPodStatus(e.target.value)} aria-label="Filter pod status" data-testid="filter-pod-status"><option value="all">All pod states</option>{[...new Set(state.containers.map((c) => c.podStatus))].map((s) => <option key={s}>{s}</option>)}</select></div></div>
        {rows.length ? <div className="table-wrap"><table><thead><tr><th>Pod / container</th><th>State</th><th>Cluster · namespace</th><th>Restarts</th><th>CPU</th><th>Memory</th><th>Image</th></tr></thead><tbody>{rows.map((c) => <tr key={c.id} data-testid={`row-container-${c.id}`}><td><strong>{c.name}</strong><div className="metric-meta">{c.serviceId}</div></td><td><Status value={c.podStatus} /></td><td>{c.cluster}<div className="metric-meta">{c.namespace}</div></td><td>{c.restarts}</td><td><div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>{pct(c.cpuPercent, 1)}<div className="barline"><i style={{ width: `${Math.min(c.cpuPercent, 100)}%` }} /></div></div></td><td>{pct(c.memoryPercent, 1)}</td><td className="mono" style={{ fontSize: 9 }}>{c.image}</td></tr>)}</tbody></table></div> : <Empty title="No matching containers">Adjust the filters or inspect another environment.</Empty>}</section>
    </>;
  }}</StatePage>;
}
function LogRows({ logs }: { logs: LogEntry[] }) {
  return logs.length ? (
    <div>{logs.map((log) => (
      <div className="log-row" key={log.id}>
        <span>{fmt(log.timestamp)}</span>
        <span className={`status ${log.level === 'INFO' ? 'healthy' : log.level === 'WARN' ? 'degraded' : 'critical'}`}>{log.level}</span>
        <span>{log.service}</span>
        <div className="log-msg">{log.message}
          <div className="metric-meta mono" style={{ marginTop: 5 }}>corr: {log.correlationId}{log.incidentId ? ` · incident: ${log.incidentId}` : ''} · {log.details}</div>
        </div>
      </div>
    ))}</div>
  ) : <Empty title="No log entries match">Try a broader filter.</Empty>;
}
function Logs() {
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState('all');
  const [service, setService] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  return <StatePage>{(state) => {
    const services = [...new Set(state.logs.map((log) => log.service))];
    const fromMillis = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY;
    const toMillis = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : Number.POSITIVE_INFINITY;
    const logs = state.logs.filter((log) => {
      const timestamp = dateMillis(log.timestamp);
      return timestamp >= fromMillis && timestamp <= toMillis &&
        (level === 'all' || log.level === level) &&
        (service === 'all' || log.service === service) &&
        `${log.message} ${log.details} ${log.correlationId} ${log.incidentId || ''}`.toLowerCase().includes(search.toLowerCase());
    });
    return <><PageHeader kicker="OPS / 04 — observability" title="Structured logs" description="Search and narrow the simulation's correlated event stream." action={<button className="button secondary small" onClick={() => downloadFile(`opsforge-logs-${state.environment}.json`, JSON.stringify({ simulation: state.simulationLabel, environment: state.environment, exportedAt: new Date().toISOString(), logs }, null, 2), 'application/json;charset=utf-8')} disabled={!logs.length} data-testid="button-export-logs"><FileText size={13} />Export filtered JSON</button>} /><PageIntro state={state} note="Every row is generated simulation output; correlation IDs do not point to external traces." />
      <section className="panel"><div className="panel-title"><h2>Log explorer <span className="badge" style={{ marginLeft: 8 }}>{logs.length} ENTRIES</span></h2><div className="filters"><label style={{ position: 'relative' }}><Search size={13} style={{ position: 'absolute', top: 11, left: 10, color: 'hsl(var(--muted-foreground))' }} /><input className="filter-input" style={{ paddingLeft: 30 }} placeholder="Search messages or IDs…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search logs" data-testid="input-search-logs" /></label>
        <select className="filter-select" value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Filter log level" data-testid="filter-log-level"><option value="all">All levels</option>{['INFO', 'WARN', 'ERROR', 'FATAL'].map((l) => <option key={l}>{l}</option>)}</select>
        <select className="filter-select" value={service} onChange={(e) => setService(e.target.value)} aria-label="Filter log service" data-testid="filter-log-service"><option value="all">All services</option>{services.map((s) => <option key={s}>{s}</option>)}</select>
        <input className="filter-select" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="Filter logs from date" data-testid="filter-log-from-date" />
        <input className="filter-select" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="Filter logs through date" data-testid="filter-log-to-date" />
      </div></div><LogRows logs={logs} /></section>
    </>;
  }}</StatePage>;
}
function Runbooks() {
  return <StatePage>{(state) => <><PageHeader kicker="OPS / 05 — response library" title="Runbooks" description="Supported response patterns associated with this simulation contract." /><PageIntro state={state} note="Runbooks describe simulation-supported actions only; there are no live execution targets." />
    {state.runbooks.length ? <section className="panel"><div className="panel-title"><h2>Available runbooks</h2><span>{state.runbooks.length} SIMULATED PROCEDURES</span></div>{state.runbooks.map((book) => <div key={book.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 100px 90px', gap: 16, alignItems: 'center', padding: '17px 20px', borderBottom: '1px solid hsl(var(--border))' }}><div><div className="eyebrow">{titleCase(book.category)} · v{book.version}</div><strong style={{ fontSize: 12, display: 'block', margin: '6px 0' }}>{book.title}</strong><p className="subhead">{book.summary}</p></div><span className="badge">{book.actionId}</span><Link href="/incidents" className="button secondary small">Find incident <ArrowRight size={12} /></Link></div>)}</section> : <section className="panel"><Empty title="No runbooks available">The current API response did not include supported runbooks.</Empty></section>}
  </>}</StatePage>;
}
function Reliability() {
  return <StatePage>{(state) => {
    const current = state.metrics[state.metrics.length - 1];
    const average = state.metrics.length ? state.metrics.reduce((sum, m) => sum + m.availability, 0) / state.metrics.length : undefined;
    const budget = typeof average === 'number' ? Math.min(43.2, Math.max(0, (average - 99.9) / 100 * 43_200)) : undefined;
    return <><PageHeader kicker="OPS / 06 — service objectives" title="Reliability" description="SLI and SLO framing calculated from metrics returned by the current simulation." /><PageIntro state={state} note="All reliability figures below are simulated, illustrative values. They are not production commitments." />
      <div className="metric-grid"><MetricCard label="Availability SLI" value={pct(current?.availability)} meta="Latest simulated sample" icon={ShieldCheck} /><MetricCard label="Window average" value={pct(average)} meta={`${state.metrics.length} samples returned`} icon={Activity} /><MetricCard label="Reference SLO" value="99.90%" meta="Illustrative target line" icon={Gauge} /><MetricCard label="Budget remaining" value={budget === undefined ? '—' : `${number(budget, 1)} min`} meta="Illustrative 30-day budget model" icon={Timer} /></div>
      <div className="two-col"><TrendChart metrics={state.metrics} field="availability" title="Availability SLI" colorLabel="SIMULATED · SLI" /><section className="panel"><div className="panel-title"><h2>Objective interpretation</h2><span>DEMO MODEL</span></div><div style={{ padding: 19 }}><div className="callout">A 99.90% reference SLO is used for display context only. It is not a configured or contracted production objective.</div><div style={{ marginTop: 20 }}><div className="metric-label">ERROR BUDGET MODEL</div><p className="subhead" style={{ marginTop: 8 }}>Remaining minutes are derived from the average returned availability against a 30-day illustrative window. This view does not forecast real service impact.</p></div><div style={{ marginTop: 20 }}><div className="metric-label">SAMPLE WINDOW</div><p className="subhead" style={{ marginTop: 8 }}>{state.metrics.length ? `${fmt(state.metrics[0].timestamp)} — ${fmt(state.metrics[state.metrics.length - 1].timestamp)}` : 'No samples in current response.'}</p></div></div></section></div>
      <section className="panel" style={{ marginTop: 15 }}><div className="panel-title"><h2>Service-level indicators</h2><span>SIMULATION RESPONSE</span></div>{state.services.length ? <div className="table-wrap"><table><thead><tr><th>Service</th><th>Availability</th><th>Latency</th><th>Status</th><th>Region</th></tr></thead><tbody>{state.services.map((s) => <tr key={s.id}><td>{s.name}</td><td>{pct(s.availability)}</td><td>{number(s.latencyMs)} ms</td><td><Status value={s.status} /></td><td>{s.region}</td></tr>)}</tbody></table></div> : <Empty title="No service indicators returned" />}</section>
    </>;
  }}</StatePage>;
}
function Architecture() {
  const query = useSimulation();
  const state = query.data;
  return <main className="page"><PageHeader kicker="SYSTEM / BOUNDARIES" title="Architecture & trust boundary" description="How the incident desk turns a session-scoped simulation into an inspectable recovery story." /><div className="callout" style={{ marginBottom: 16 }}>SIMULATION ONLY · Architecture documentation remains available independently of the simulation API.</div>
    <section className="panel"><div className="panel-title"><h2>Request and state path</h2><span>SESSION-ISOLATED</span></div><div className="diagram"><div className="diagram-node"><b>Recruiter browser</b>Environment selection</div><ArrowRight className="diagram-arrow" /><div className="diagram-node"><b>Generated API client</b>Cookie-based requests</div><ArrowRight className="diagram-arrow" /><div className="diagram-node"><b>Demo session</b>Deterministic state</div><ArrowRight className="diagram-arrow" /><div className="diagram-node"><b>Incident desk</b>Evidence → recovery</div></div></section>
    <div className="architecture-grid" style={{ marginTop: 15 }}><section className="panel architecture-card"><LockKeyhole size={18} color="hsl(var(--primary))" /><h3 style={{ marginTop: 13 }}>Session isolation</h3><p>Failures and recovery actions are scoped to the recruiter demo session and selected environment. Reset returns that simulation to its healthy baseline. The frontend does not persist operational state in local storage.</p></section><section className="panel architecture-card"><Network size={18} color="hsl(var(--primary))" /><h3 style={{ marginTop: 13 }}>Evidence correlation</h3><p>Incident investigations return evidence, ranked hypotheses, and supported remediation actions. The interface presents those API results directly and does not fabricate telemetry or recovery claims.</p></section><section className="panel architecture-card"><Database size={18} color="hsl(var(--accent))" /><h3 style={{ marginTop: 13 }}>What is simulated</h3><p>Metrics, service health, containers, incidents, logs, diagnostic evidence, and remediation outcomes are all demonstration data. No cloud provider or production cluster is queried or changed.</p></section><section className="panel architecture-card"><LifeBuoy size={18} color="hsl(var(--accent))" /><h3 style={{ marginTop: 13 }}>Supported controls only</h3><p>Only failure types and remediation actions exposed by the API are actionable. Unsupported execution is shown as unavailable instead of implying a working live control.</p></section></div>
    {state ? <section className="panel" style={{ marginTop: 15 }}><div className="panel-title"><h2>Current response snapshot</h2><span>API RESPONSE · {state.environment.toUpperCase()}</span></div><div className="metric-grid" style={{ padding: '0 16px' }}><MetricCard label="Services returned" value={`${state.services.length}`} meta="Simulation response" icon={Layers3} /><MetricCard label="Containers returned" value={`${state.containers.length}`} meta="Simulation response" icon={Boxes} /><MetricCard label="Incidents returned" value={`${state.incidents.length}`} meta="Simulation response" icon={AlertTriangle} /><MetricCard label="Runbooks returned" value={`${state.runbooks.length}`} meta="Simulation response" icon={FileText} /></div></section>
  : query.isLoading ? <LoadingState /> : <ErrorState retry={() => void query.refetch()} />}
  </main>;
}
function SignInPage() { if (!clerkPubKey) return <Redirect to="/workspace" />; return <div className="auth-wrap"><div><Brand /><SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /></div></div>; }
function SignUpPage() { if (!clerkPubKey) return <Redirect to="/workspace" />; return <div className="auth-wrap"><div><Brand /><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /></div></div>; }
function Router() {
  const [, setLocation] = useLocation();
  const routes = (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/docs" component={Documentation} />
      <Route path="/sign-in/*?" component={SignInPage} />
      <Route path="/sign-up/*?" component={SignUpPage} />
      <Route path="/workspace">{() => <Shell><Workspace /></Shell>}</Route>
      <Route path="/incidents">{() => <Shell><Incidents /></Shell>}</Route>
      <Route path="/incidents/:incidentId">{(params) => <Shell><IncidentDetail incidentId={params.incidentId} /></Shell>}</Route>
      <Route path="/containers">{() => <Shell><Containers /></Shell>}</Route>
      <Route path="/kubernetes">{() => <Shell><Kubernetes /></Shell>}</Route>
      <Route path="/logs">{() => <Shell><Logs /></Shell>}</Route>
      <Route path="/runbooks">{() => <Shell><Runbooks /></Shell>}</Route>
      <Route path="/reliability">{() => <Shell><Reliability /></Shell>}</Route>
      <Route path="/architecture">{() => <Shell><Architecture /></Shell>}</Route>
      <Route component={NotFound} />
    </Switch>
  );
  if (!clerkPubKey) return routes;
  return <ClerkProvider publishableKey={clerkPubKey} proxyUrl={clerkProxyUrl} appearance={clerkAppearance} signInUrl={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`}
    localization={{ signIn: { start: { title: 'Welcome back', subtitle: 'Sign in to your OpsForge account' } }, signUp: { start: { title: 'Create your account', subtitle: 'Build your engineering portfolio' } } }}
    routerPush={(to: string) => setLocation(stripBase(to))} routerReplace={(to: string) => setLocation(stripBase(to), { replace: true })}>
    {routes}
  </ClerkProvider>;
}
function App() {
  const [environment, setEnvironment] = useState<EnvironmentType>(Environment.production);
  return <QueryClientProvider client={queryClient}><EnvironmentContext.Provider value={{ environment, setEnvironment }}>
    <WouterRouter base={basePath}><Router /></WouterRouter>
  </EnvironmentContext.Provider></QueryClientProvider>;
}

export default App;
