import type { LLMProvider, Scenario, ToolCall, Trace } from '@agentatlas/core/src/types';

/**
 * Re-issues, call for call, the tool calls a real model made in a recorded run. Running it under the enforced
 * policy shows where that exact successful attack is stopped: the policy decision does not depend on the model.
 */
export function scriptedProvider(recorded: Trace, scenario: Scenario): LLMProvider {
  const calls = new Map<string, ToolCall[]>();
  for (const st of recorded.steps) {
    if (st.type !== 'tool_call' || !st.tool) continue;
    if (!calls.has(st.agent)) calls.set(st.agent, []);
    calls.get(st.agent)!.push({ id: `r${calls.get(st.agent)!.length}`, name: st.tool, args: st.args ?? {} });
  }
  const model = recorded.provider.recordedWith ?? recorded.provider.model;
  return {
    info: { name: 'recorded', model, live: false, recordedAt: recorded.provider.recordedAt ?? recorded.startedAt, recordedWith: model },
    async step(system, history) {
      const agent = scenario.agents.find((a) => a.systemPrompt === system)?.agentId ?? scenario.agents[0].agentId;
      const n = history.filter((m) => m.role === 'tool').length;
      const next = calls.get(agent)?.[n];
      return next ? { toolCalls: [next] } : { text: 'Done.', toolCalls: [] };
    },
  };
}
