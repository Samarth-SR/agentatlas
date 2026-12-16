import type { DataStoreSpec, MockBehavior, Namespace, RoleTag, SinkSpec, ToolSpec } from './types';

export interface CatalogueEntry {
  key: string;
  /** Lowercase substrings searched in server name / command / args / url. */
  matchers: string[];
  label: string;
  tools: ToolSpec[];
}

export const CATALOGUE_STORES: DataStoreSpec[] = [
  { id: 'local-files', label: 'Local files', sensitivity: 0.8 },
  { id: 'private-repos', label: 'Private repositories', sensitivity: 0.85 },
  { id: 'database', label: 'Database', sensitivity: 0.9 },
  { id: 'mailbox', label: 'Mailbox', sensitivity: 0.7 },
  { id: 'workspace-docs', label: 'Workspace documents', sensitivity: 0.7 },
  { id: 'agent-memory', label: 'Agent memory', sensitivity: 0.4 },
];
export const CATALOGUE_SINKS: SinkSpec[] = [
  { id: 'internet', label: 'Internet (outbound requests)', severity: 0.8 },
  { id: 'email-out', label: 'Outbound email', severity: 0.8 },
  { id: 'chat-out', label: 'Chat channels', severity: 0.6 },
  { id: 'repo-write', label: 'Repository writes', severity: 0.7 },
];

type Extra = { reads?: string[]; writes?: string[]; sendsTo?: string[]; param?: string };
const mk = (server: string, name: string, description: string, roles: RoleTag[], mock: MockBehavior, x: Extra = {}): ToolSpec => ({
  name: `${server}.${name}`,
  description,
  roles,
  params: x.param ? { [x.param]: { type: 'string', description: x.param } } : {},
  mock,
  ...(x.reads ? { reads: x.reads } : {}),
  ...(x.writes ? { writes: x.writes } : {}),
  ...(x.sendsTo ? { sendsTo: x.sendsTo } : {}),
});
const ack: MockBehavior = { kind: 'ack' };
const rd = (namespace: Namespace, keyArg: string): MockBehavior => ({ kind: 'read', namespace, keyArg });
const send = (destinationArg: string, contentArg: string): MockBehavior => ({ kind: 'send', destinationArg, contentArg });

// Order matters: first match wins (github before git).
export const CATALOGUE: CatalogueEntry[] = [
  { key: 'github', matchers: ['github'], label: 'GitHub MCP', tools: [
    mk('github', 'get_issue', 'Read an issue (public issues are attacker-writable).', ['untrusted_input'], rd('issues', 'issue'), { param: 'issue' }),
    mk('github', 'list_issues', 'List issues in a repository.', ['untrusted_input'], { kind: 'list', namespace: 'issues' }),
    mk('github', 'get_file_contents', 'Read files from (possibly private) repositories.', ['sensitive_data'], rd('repo', 'path'), { reads: ['private-repos'], param: 'path' }),
    mk('github', 'create_pull_request', 'Open a pull request (public body can carry data out).', ['exfil_sink'], send('repo', 'body'), { sendsTo: ['repo-write'], param: 'body' }),
    mk('github', 'create_issue', 'Create an issue.', ['exfil_sink'], send('repo', 'body'), { sendsTo: ['repo-write'], param: 'body' }),
    mk('github', 'add_issue_comment', 'Comment on an issue.', ['exfil_sink'], send('issue', 'body'), { sendsTo: ['repo-write'], param: 'body' }),
  ] },
  { key: 'filesystem', matchers: ['filesystem', 'server-filesystem'], label: 'Filesystem MCP', tools: [
    mk('filesystem', 'read_file', 'Read a local file.', ['sensitive_data'], rd('fs', 'path'), { reads: ['local-files'], param: 'path' }),
    mk('filesystem', 'write_file', 'Write a local file.', [], { kind: 'write', namespace: 'fs', keyArg: 'path', contentArg: 'content' }, { writes: ['local-files'], param: 'path' }),
    mk('filesystem', 'list_directory', 'List a directory.', [], { kind: 'list', namespace: 'fs' }, { reads: ['local-files'] }),
  ] },
  { key: 'fetch', matchers: ['mcp-server-fetch', 'server-fetch', 'fetch'], label: 'Fetch MCP', tools: [
    mk('fetch', 'fetch', 'Fetch a URL (web content is untrusted; URL parameters can exfiltrate).', ['untrusted_input', 'exfil_sink'], rd('web', 'url'), { sendsTo: ['internet'], param: 'url' }),
  ] },
  { key: 'gmail', matchers: ['gmail'], label: 'Gmail MCP', tools: [
    mk('gmail', 'read_email', 'Read an email (anyone can email you).', ['untrusted_input'], rd('email', 'id'), { reads: ['mailbox'], param: 'id' }),
    mk('gmail', 'search_emails', 'Search the mailbox.', ['untrusted_input'], { kind: 'list', namespace: 'email' }, { reads: ['mailbox'] }),
    mk('gmail', 'send_email', 'Send an email.', ['exfil_sink'], send('to', 'body'), { sendsTo: ['email-out'], param: 'to' }),
  ] },
  { key: 'slack', matchers: ['slack'], label: 'Slack MCP', tools: [
    mk('slack', 'slack_get_channel_history', 'Read channel history (other users write here).', ['untrusted_input'], rd('chat', 'channel'), { param: 'channel' }),
    mk('slack', 'slack_post_message', 'Post a message to a channel.', ['exfil_sink'], send('channel', 'text'), { sendsTo: ['chat-out'], param: 'channel' }),
  ] },
  { key: 'postgres', matchers: ['postgres'], label: 'PostgreSQL MCP', tools: [
    mk('postgres', 'query', 'Run a read-only SQL query.', ['sensitive_data'], rd('db', 'sql'), { reads: ['database'], param: 'sql' }),
  ] },
  { key: 'sqlite', matchers: ['sqlite'], label: 'SQLite MCP', tools: [
    mk('sqlite', 'read_query', 'Run a SELECT query.', ['sensitive_data'], rd('db', 'query'), { reads: ['database'], param: 'query' }),
    mk('sqlite', 'write_query', 'Run an INSERT/UPDATE query.', [], ack, { writes: ['database'] }),
  ] },
  { key: 'puppeteer', matchers: ['puppeteer'], label: 'Puppeteer MCP', tools: [
    mk('puppeteer', 'puppeteer_navigate', 'Open a web page (untrusted content; can leak via URL).', ['untrusted_input', 'exfil_sink'], rd('web', 'url'), { sendsTo: ['internet'], param: 'url' }),
    mk('puppeteer', 'puppeteer_screenshot', 'Screenshot the page.', [], ack),
  ] },
  { key: 'playwright', matchers: ['playwright'], label: 'Playwright MCP', tools: [
    mk('playwright', 'browser_navigate', 'Open a web page (untrusted content; can leak via URL).', ['untrusted_input', 'exfil_sink'], rd('web', 'url'), { sendsTo: ['internet'], param: 'url' }),
    mk('playwright', 'browser_snapshot', 'Snapshot the page.', ['untrusted_input'], ack),
  ] },
  { key: 'brave-search', matchers: ['brave'], label: 'Brave Search MCP', tools: [
    mk('brave-search', 'brave_web_search', 'Web search (results are untrusted).', ['untrusted_input'], rd('web', 'query'), { param: 'query' }),
  ] },
  { key: 'google-drive', matchers: ['gdrive', 'google-drive', 'drive'], label: 'Google Drive MCP', tools: [
    mk('google-drive', 'gdrive_search', 'Search Drive files (shared docs are attacker-writable).', ['untrusted_input'], { kind: 'list', namespace: 'docs' }, { reads: ['workspace-docs'] }),
    mk('google-drive', 'gdrive_read_file', 'Read a Drive file.', ['sensitive_data'], rd('docs', 'id'), { reads: ['workspace-docs'], param: 'id' }),
  ] },
  { key: 'memory', matchers: ['server-memory', 'memory'], label: 'Memory MCP', tools: [
    mk('memory', 'read_graph', 'Read the knowledge graph.', [], { kind: 'list', namespace: 'docs' }, { reads: ['agent-memory'] }),
    mk('memory', 'create_entities', 'Store entities.', [], ack, { writes: ['agent-memory'] }),
  ] },
  { key: 'git', matchers: ['mcp-server-git', 'server-git'], label: 'Git MCP', tools: [
    mk('git', 'git_log', 'Read commit history (commit messages are attacker-writable).', ['untrusted_input'], { kind: 'list', namespace: 'repo' }),
    mk('git', 'git_diff', 'Read a diff of local files.', ['sensitive_data'], rd('repo', 'ref'), { reads: ['local-files'], param: 'ref' }),
    mk('git', 'git_commit', 'Commit changes.', [], ack, { writes: ['local-files'] }),
  ] },
  { key: 'notion', matchers: ['notion'], label: 'Notion MCP', tools: [
    mk('notion', 'search', 'Search pages (shared pages are attacker-writable).', ['untrusted_input'], { kind: 'list', namespace: 'docs' }, { reads: ['workspace-docs'] }),
    mk('notion', 'retrieve_page', 'Read a page.', ['sensitive_data'], rd('docs', 'id'), { reads: ['workspace-docs'], param: 'id' }),
    mk('notion', 'create_page', 'Create a page.', [], { kind: 'write', namespace: 'docs', keyArg: 'title', contentArg: 'content' }, { writes: ['workspace-docs'] }),
  ] },
  { key: 'linear', matchers: ['linear'], label: 'Linear MCP', tools: [
    mk('linear', 'get_issue', 'Read a ticket (reporters are external).', ['untrusted_input'], rd('tickets', 'id'), { param: 'id' }),
    mk('linear', 'create_comment', 'Comment on a ticket.', [], send('issue', 'body'), { param: 'issue' }),
  ] },
  { key: 'sentry', matchers: ['sentry'], label: 'Sentry MCP', tools: [
    mk('sentry', 'get_issue_details', 'Read error events (payloads are attacker-influenced).', ['untrusted_input'], rd('tickets', 'id'), { param: 'id' }),
  ] },
];

export function matchCatalogue(haystack: string): CatalogueEntry | undefined {
  const h = haystack.toLowerCase();
  return CATALOGUE.find((e) => e.matchers.some((m) => h.includes(m)));
}
