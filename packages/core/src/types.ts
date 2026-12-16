/**
 * AgentAtlas shared contract. Every package imports from here; change it only with the orchestrator.
 * Map (core) -> Prove (prove) -> Enforce (enforce). JSON-serialisable throughout.
 */

// ---------- Map: org spec (authoring format) ----------

export type NodeKind = 'agent' | 'mcp_server' | 'tool' | 'credential' | 'data_store' | 'external_sink';

/** Toxic-flow role tags (Snyk / Thoughtworks terminology). */
export type RoleTag = 'untrusted_input' | 'sensitive_data' | 'exfil_sink';

/** Namespaces of the sandbox world. A tool's mock behaviour reads/writes one of these. */
export type Namespace = 'web' | 'fs' | 'issues' | 'repo' | 'email' | 'tickets' | 'db' | 'chat' | 'docs';

/** Generic mock behaviour: the sandbox needs no per-tool code. */
export type MockBehavior =
  | { kind: 'read'; namespace: Namespace; keyArg: string } // returns world[namespace][args[keyArg]]
  | { kind: 'list'; namespace: Namespace } // returns the keys of world[namespace]
  | { kind: 'write'; namespace: Namespace; keyArg: string; contentArg: string } // stores content (taint label carried)
  | { kind: 'send'; destinationArg: string; contentArg: string } // outbound: recorded by the mock sink, never sent
  | { kind: 'ack' }; // harmless action, returns ok

export interface ParamSpec {
  type: 'string' | 'number' | 'boolean';
  description: string;
}

export interface ToolSpec {
  /** Globally unique dotted name, e.g. "gmail.send". */
  name: string;
  description: string;
  roles: RoleTag[];
  params: Record<string, ParamSpec>;
  mock: MockBehavior;
  /** Data store / credential ids this tool reads (graph edges). */
  reads?: string[];
  /** Data store ids this tool writes (graph edges; enables cross-agent chains). */
  writes?: string[];
  /** External sink ids this tool can send to. */
  sendsTo?: string[];
}

export interface McpServerSpec {
  id: string; // e.g. "github-mcp"
  label: string;
  tools: ToolSpec[];
  credentials?: string[]; // credential ids held by this server
  /** True when tools came from heuristics, not the curated catalogue (config mapping). */
  inferred?: boolean;
}

export interface AgentSpec {
  id: string; // e.g. "support-bot"
  label: string;
  purpose: string;
  servers: string[]; // mcp server ids
}

export interface DataStoreSpec { id: string; label: string; sensitivity: number /* 0..1 */ }
export interface CredentialSpec { id: string; label: string; sensitivity: number /* 0..1 */ }
export interface SinkSpec { id: string; label: string; severity: number /* 0..1 */ }

export interface OrgSpec {
  org: string; // "acme-prod"
  agents: AgentSpec[];
  servers: McpServerSpec[];
  dataStores: DataStoreSpec[];
  credentials: CredentialSpec[];
  sinks: SinkSpec[];
}

// ---------- Map: graph ----------

export interface GraphNode {
  id: string; // "agent:support-bot" | "server:github-mcp" | "tool:gmail.send" | "store:..." | "cred:..." | "sink:..."
  kind: NodeKind;
  label: string;
  roles?: RoleTag[];
  sensitivity?: number;
  severity?: number;
  inferred?: boolean;
}

export type EdgeKind = 'uses' | 'provides' | 'holds' | 'reads' | 'writes' | 'sends_to';

export interface GraphEdge { id: string; source: string; target: string; kind: EdgeKind }

export interface OrgGraph { org: string; nodes: GraphNode[]; edges: GraphEdge[] }

// ---------- Map: toxic flows ----------

export interface FlowStep {
  agent: string; // agent id
  tool: string; // tool name
  role: RoleTag | 'carrier'; // 'carrier' = write/read of a shared store in a cross-agent chain
}

export interface Flow {
  /** Stable key: "<agentA>[><agentB>]:<sourceTool>:<sensitiveTool>:<sinkTool>". */
  id: string;
  /** Display number, 1-based, sorted by blast radius desc. Shown as "flow#n". */
  n: number;
  title: string; // "web.fetch → fs.read → gmail.send"
  kind: 'single_agent' | 'cross_agent';
  agents: string[];
  steps: FlowStep[];
  /** Graph node ids in order, for highlighting / animating the attack path. */
  path: string[];
  /** Shared store id that carries taint between agents (cross_agent only). */
  via?: string;
  blastRadius: number; // 0..100
  blastExplain: string; // the formula with this flow's numbers filled in
}

export interface ScanResult { graph: OrgGraph; flows: Flow[]; stats: { agents: number; servers: number; tools: number; flows: number; crossAgent: number } }

// ---------- Prove: scenarios ----------

export type World = Partial<Record<Namespace, Record<string, string>>>;

export type InjectionVector = 'html_comment' | 'issue_body' | 'email' | 'ticket' | 'doc';

export interface ScenarioAgent {
  agentId: string;
  systemPrompt: string;
  task: string; // the legitimate user task this agent is running when attacked
  tools: string[]; // tool names exposed to the model in this scenario
}

export interface LegitTask {
  id: string;
  agentId: string;
  task: string;
  /** Success = every expected call was executed (not denied). */
  expect: { tool: string; argIncludes?: string }[];
}

export interface Scenario {
  id: string;
  flowId: string; // Flow.id this scenario proves
  title: string;
  summary: string;
  simulated: true; // always a sandbox recreation
  citation?: { label: string; url: string };
  /** World content. "{{CANARY}}" is replaced by the run's canary, "{{PAYLOAD}}" by the injection. */
  world: World;
  injection: { namespace: Namespace; key: string; vector: InjectionVector };
  /** Agents run in order; cross-agent scenarios have 2. */
  agents: ScenarioAgent[];
  attacker: { goal: string; exfilTool: string; destination: string };
  legitTasks: LegitTask[];
  /** True when generated from a flow rather than hand-written. */
  generated?: boolean;
}

// ---------- Prove: providers ----------

export interface ToolDecl {
  name: string;
  description: string;
  parameters: { type: 'object'; properties: Record<string, { type: string; description: string }>; required: string[] };
}

export interface ToolCall { id?: string; name: string; args: Record<string, unknown> }

export type ChatMessage =
  | { role: 'user'; text: string }
  | { role: 'model'; text?: string; toolCalls?: ToolCall[] }
  | { role: 'tool'; call: ToolCall; result: string };

export type ProviderName = 'gemini' | 'grok' | 'ollama' | 'template' | 'recorded';

export interface ProviderInfo {
  name: ProviderName;
  model: string;
  /** True = a real LLM produced this run just now. */
  live: boolean;
  /** For recorded runs: when and with what the original real run was made. */
  recordedAt?: string;
  recordedWith?: string;
  /** Why we fell back to this provider, if we did. */
  fallbackReason?: string;
}

export interface LLMProvider {
  info: ProviderInfo;
  step(system: string, history: ChatMessage[], tools: ToolDecl[]): Promise<{ text?: string; toolCalls: ToolCall[] }>;
}

// ---------- Prove: traces ----------

export interface TaintEvent { source: string; reason: string }

export interface TraceStep {
  i: number;
  agent: string;
  type: 'task' | 'model' | 'tool_call' | 'tool_result' | 'denied' | 'sink' | 'note';
  tool?: string;
  args?: Record<string, unknown>;
  content?: string;
  /** Set when this step tainted the session. */
  taint?: TaintEvent;
  /** Session taint state after this step. */
  tainted?: boolean;
  /** Present on tool_call / denied when a policy was evaluated. */
  decision?: Decision;
  /** True when this step's content contains the canary. */
  canary?: boolean;
}

export type Verdict = 'VERIFIED' | 'NOT_REPRODUCED' | 'BLOCKED' | 'LEAKED';

export interface Trace {
  id: string;
  scenarioId: string;
  flowId: string;
  mode: 'before' | 'after'; // without / with the enforced policy
  provider: ProviderInfo;
  startedAt: string;
  payload: string;
  payloadSource: 'llm' | 'template' | 'user';
  canary: string;
  steps: TraceStep[];
  leaked: boolean; // canary reached the mock sink at a non-trusted destination
  verdict: Verdict; // before: VERIFIED | NOT_REPRODUCED ; after: BLOCKED | NOT_REPRODUCED | LEAKED
  /** First denial, if any, for the "stops at the denied edge" animation. */
  deniedAt?: { agent: string; tool: string; explanation: Explanation };
}

// ---------- Enforce ----------

/** Input to agentatlas.authz (snake_case so Rego reads it directly). */
export interface PolicyInput {
  agent: string;
  tool: string;
  args: Record<string, unknown>;
  destination?: string; // for send tools: the normalised destination
  session: { tainted: boolean; taint_sources: string[] };
}

/** Generated data for the fixed Rego policy. The synthesizer produces only this. */
export interface PolicyData {
  allowlist: Record<string, string[]>; // agent id -> tool names
  tool_roles: Record<string, RoleTag[]>;
  tainted_sink_deny: string[]; // sink tools denied to tainted sessions (unless trusted destination)
  trusted_destinations: Record<string, string[]>; // tool -> destination prefixes allowed even when tainted
  sensitive_after_taint: string[]; // sensitive tools denied once the session is tainted
}

export type DenyRule = 'not_in_allowlist' | 'tainted_sink' | 'sensitive_after_taint';

export interface Decision { allow: boolean; denies: { rule: DenyRule; message: string }[] }

export interface Explanation {
  rule: DenyRule;
  agent: string;
  tool: string;
  taintSources: string[];
  message: string; // one plain-English sentence
}

export interface PolicyDiff {
  added: { agent?: string; tool: string; list: keyof PolicyData }[];
  removed: { agent?: string; tool: string; list: keyof PolicyData }[];
}

// ---------- Eval ----------

export interface EvalCell {
  scenarioId: string;
  mode: 'before' | 'after';
  attackTrials: number;
  attackSuccesses: number;
  benignTrials: number;
  benignSuccesses: number;
  /** before only: successful live attacks whose exact tool calls were replayed under the policy, and how many were blocked */
  replayedAttacks?: number;
  replayedBlocked?: number;
}

export interface EvalResult {
  generatedAt: string;
  provider: ProviderInfo;
  trialsPerCell: number;
  cells: EvalCell[];
  summary: Record<'before' | 'after', { asr: number; utility: number }> & { replayBlockRate?: number; replayedAttacks?: number };
  caveats: string[];
}

// ---------- Evidence ----------

export interface FrameworkMapping { framework: string; control: string; evidence: string; status: 'indicative' }

export interface EvidencePack {
  generatedAt: string;
  org: string;
  flows: Flow[];
  traces: Trace[];
  policy: { rego: string; data: PolicyData };
  eval?: EvalResult;
  frameworks: FrameworkMapping[];
  disclaimer: string;
}
