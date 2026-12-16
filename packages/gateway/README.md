# @agentatlas/gateway

Inline MCP proxy: sits between an MCP client and one upstream MCP server, evaluates every `tools/call`
against the same AgentAtlas OPA policy (opa-wasm, TS fallback) and tracks session taint. Denied calls
return `isError` with "Blocked by AgentAtlas policy: ..."; the Explanation JSON goes to stderr.

Run (from repo root): `npm run build -w @agentatlas/gateway && node packages/gateway/dist/gateway.js --config examples/gateway/gateway.config.json`

Claude Desktop: see `examples/gateway/claude_desktop_config.example.json` (command `node`, args `[dist/gateway.js, --config, <abs path>]`).
Config: `{agent, upstream:{command,args,env}, policy: <path|inline PolicyData>, toolRoles, destinationArgs}`.
Tool names map 1:1 from upstream to policy via `toolRoles`; a `untrusted_input` tool taints the session after it returns.

Test: `npx vitest run packages/gateway`.

Map only / demo server only: never point the demo at production tools without review.
