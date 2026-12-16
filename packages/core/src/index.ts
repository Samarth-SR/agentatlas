import type { OrgSpec, ScanResult } from './types';
import { buildGraph } from './graph';
import { findFlows } from './flows';

export * from './types';
export * from './graph';
export * from './flows';
export * from './score';
export * from './catalogue';
export * from './config-map';

export function scan(spec: OrgSpec): ScanResult {
  const graph = buildGraph(spec);
  const flows = findFlows(spec, graph);
  return {
    graph,
    flows,
    stats: {
      agents: spec.agents.length,
      servers: spec.servers.length,
      tools: graph.nodes.filter((n) => n.kind === 'tool').length,
      flows: flows.length,
      crossAgent: flows.filter((f) => f.kind === 'cross_agent').length,
    },
  };
}
export * from './fixtures/index';
