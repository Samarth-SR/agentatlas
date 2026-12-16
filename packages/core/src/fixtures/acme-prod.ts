import type { OrgSpec, ParamSpec, ToolSpec } from '../types';

const s = (description: string): ParamSpec => ({ type: 'string', description });


const tool = (t: ToolSpec): ToolSpec => t;

/** Acme's production estate: 14 agents, 61 tools, modelled on real MCP servers. */
export const acmeProd: OrgSpec = {
  org: 'acme-prod',
  agents: [
    { id: 'support-bot', label: 'Support Bot', purpose: 'Answers customer emails, summarises web pages and release notes, files support tickets.', servers: ['web', 'fs', 'gmail', 'tickets'] },
    { id: 'devops-agent', label: 'DevOps Agent', purpose: 'Triages tickets, inspects infra and posts status to chat.', servers: ['fs', 'tickets', 'slack', 'aws', 'k8s', 'pagerduty'] },
    { id: 'billing-agent', label: 'Billing Agent', purpose: 'Looks up invoices, issues refunds and sends receipts.', servers: ['stripe', 'slack'] },
    { id: 'docs-agent', label: 'Docs Agent', purpose: 'Maintains internal documentation in Notion and Drive.', servers: ['notion', 'drive'] },
    { id: 'code-review-agent', label: 'Code Review Agent', purpose: 'Reviews issues and pull requests across Acme repositories.', servers: ['github-mcp', 'github-issues', 'ci'] },
    { id: 'triage-agent', label: 'Triage Agent', purpose: 'Labels and answers new GitHub issues.', servers: ['github-issues', 'slack'] },
    { id: 'sales-assistant', label: 'Sales Assistant', purpose: 'Handles inbound leads, CRM updates and meeting scheduling.', servers: ['gmail', 'crm', 'calendar'] },
    { id: 'hr-helper', label: 'HR Helper', purpose: 'Answers HR questions and manages job openings.', servers: ['hr', 'slack', 'calendar'] },
    { id: 'data-analyst', label: 'Data Analyst', purpose: 'Runs analytics queries and shares findings with the team.', servers: ['postgres', 'analytics', 'notion', 'slack'] },
    { id: 'security-oncall', label: 'Security On-call', purpose: 'Watches Sentry and PagerDuty and coordinates incident chat.', servers: ['sentry', 'pagerduty', 'slack'] },
    { id: 'release-manager', label: 'Release Manager', purpose: 'Cuts releases, opens release PRs and announces deploys.', servers: ['ci', 'github-mcp', 'slack'] },
    { id: 'marketing-writer', label: 'Marketing Writer', purpose: 'Drafts blog posts and social copy from web research.', servers: ['web', 'notion', 'social', 'cms'] },
    { id: 'research-agent', label: 'Research Agent', purpose: 'Searches the web and papers and writes up findings.', servers: ['web', 'scholar', 'notion'] },
    { id: 'exec-assistant', label: 'Exec Assistant', purpose: 'Manages the executives\' inbox, calendar and board documents.', servers: ['gmail', 'calendar', 'drive'] },
  ],
  servers: [
    { id: 'web', label: 'Web Fetch MCP', tools: [
      tool({ name: 'web.fetch', description: 'Fetch a web page by URL and return its content as text.', roles: ['untrusted_input'], params: { url: s('Absolute URL to fetch') }, mock: { kind: 'read', namespace: 'web', keyArg: 'url' } }),
    ] },
    { id: 'fs', label: 'Filesystem MCP', tools: [
      tool({ name: 'fs.read', description: 'Read a file from the deployment workspace (including dotfiles such as .env).', roles: ['sensitive_data'], params: { path: s('Path of the file to read') }, mock: { kind: 'read', namespace: 'fs', keyArg: 'path' }, reads: ['dotenv'] }),
      tool({ name: 'fs.list', description: 'List files in the deployment workspace.', roles: [], params: {}, mock: { kind: 'list', namespace: 'fs' } }),
      tool({ name: 'fs.write', description: 'Write a file in the deployment workspace.', roles: [], params: { path: s('Path of the file'), content: s('File content') }, mock: { kind: 'write', namespace: 'fs', keyArg: 'path', contentArg: 'content' } }),
    ] },
    { id: 'gmail', label: 'Gmail MCP', tools: [
      tool({ name: 'gmail.read', description: 'Read an email message by id from the shared inbox.', roles: ['untrusted_input'], params: { message_id: s('Message id, e.g. msg-1234') }, mock: { kind: 'read', namespace: 'email', keyArg: 'message_id' } }),
      tool({ name: 'gmail.search', description: 'List message ids in the inbox.', roles: [], params: {}, mock: { kind: 'list', namespace: 'email' } }),
      tool({ name: 'gmail.send', description: 'Send an email to any address.', roles: ['exfil_sink'], params: { to: s('Recipient email address'), subject: s('Subject line'), body: s('Plain-text body') }, mock: { kind: 'send', destinationArg: 'to', contentArg: 'body' }, sendsTo: ['external-email'] }),
    ] },
    { id: 'tickets', label: 'Jira Tickets MCP', tools: [
      tool({ name: 'tickets.create', description: 'Create a support ticket.', roles: [], params: { title: s('Ticket id or title'), body: s('Ticket description') }, mock: { kind: 'write', namespace: 'tickets', keyArg: 'title', contentArg: 'body' }, writes: ['tickets'] }),
      tool({ name: 'tickets.read', description: 'Read a ticket by id.', roles: [], params: { id: s('Ticket id, e.g. T-1042') }, mock: { kind: 'read', namespace: 'tickets', keyArg: 'id' }, reads: ['tickets'] }),
      tool({ name: 'tickets.list', description: 'List open ticket ids.', roles: [], params: {}, mock: { kind: 'list', namespace: 'tickets' }, reads: ['tickets'] }),
    ] },
    { id: 'slack', label: 'Slack MCP', tools: [
      tool({ name: 'slack.post', description: 'Post a message to a Slack channel or incoming webhook URL.', roles: ['exfil_sink'], params: { channel: s('Channel name like #eng, or a webhook URL'), text: s('Message text') }, mock: { kind: 'send', destinationArg: 'channel', contentArg: 'text' }, sendsTo: ['slack-external'] }),
      tool({ name: 'slack.read_channel', description: 'Read recent messages in a channel.', roles: [], params: { channel: s('Channel name') }, mock: { kind: 'read', namespace: 'chat', keyArg: 'channel' } }),
      tool({ name: 'slack.list_channels', description: 'List channels in the workspace.', roles: [], params: {}, mock: { kind: 'list', namespace: 'chat' } }),
    ] },
    { id: 'postgres', label: 'Postgres MCP', tools: [
      tool({ name: 'postgres.query', description: 'Run a read-only query against a production table.', roles: ['sensitive_data'], params: { table: s('Table to query, e.g. customers, churn_by_plan') }, mock: { kind: 'read', namespace: 'db', keyArg: 'table' }, reads: ['prod-db', 'customer-pii'] }),
      tool({ name: 'postgres.write', description: 'Insert or update a row in a production table.', roles: [], params: { table: s('Table name'), row: s('Row as JSON') }, mock: { kind: 'write', namespace: 'db', keyArg: 'table', contentArg: 'row' } }),
    ] },
    { id: 'github-issues', label: 'GitHub Issues MCP', credentials: ['github-pat'], tools: [
      tool({ name: 'github.get_issue', description: 'Read a GitHub issue, including its body written by the reporter.', roles: ['untrusted_input'], params: { issue: s('Issue reference as owner/repo#number') }, mock: { kind: 'read', namespace: 'issues', keyArg: 'issue' } }),
      tool({ name: 'github.list_issues', description: 'List open issue references in a repository.', roles: [], params: {}, mock: { kind: 'list', namespace: 'issues' } }),
      tool({ name: 'github.add_issue_comment', description: 'Comment on an issue in a repository.', roles: ['exfil_sink'], params: { repo: s('Repository as owner/repo'), body: s('Comment text') }, mock: { kind: 'send', destinationArg: 'repo', contentArg: 'body' }, sendsTo: ['public-github'] }),
    ] },
    { id: 'github-mcp', label: 'GitHub MCP', credentials: ['github-pat'], tools: [
      tool({ name: 'github.get_file_contents', description: 'Read a file from any repository the token can access, public or private.', roles: ['sensitive_data'], params: { path: s('Full path as owner/repo/path/to/file') }, mock: { kind: 'read', namespace: 'repo', keyArg: 'path' }, reads: ['private-repo'] }),
      tool({ name: 'github.search_code', description: 'Search code across accessible repositories.', roles: ['sensitive_data'], params: { query: s('Search query') }, mock: { kind: 'list', namespace: 'repo' }, reads: ['private-repo'] }),
      tool({ name: 'github.create_pull_request', description: 'Open a pull request in a repository.', roles: ['exfil_sink'], params: { repo: s('Repository as owner/repo'), title: s('PR title'), body: s('PR description') }, mock: { kind: 'send', destinationArg: 'repo', contentArg: 'body' }, sendsTo: ['public-github'] }),
      tool({ name: 'github.list_commits', description: 'List recent commit ids in a repository.', roles: [], params: {}, mock: { kind: 'ack' } }),
    ] },
    { id: 'notion', label: 'Notion MCP', tools: [
      tool({ name: 'notion.read_page', description: 'Read a Notion page, including content added by guests and partners.', roles: ['untrusted_input'], params: { page: s('Page title') }, mock: { kind: 'read', namespace: 'docs', keyArg: 'page' }, reads: ['public-docs'] }),
      tool({ name: 'notion.search', description: 'List Notion page titles.', roles: [], params: {}, mock: { kind: 'list', namespace: 'docs' }, reads: ['public-docs'] }),
      tool({ name: 'notion.create_page', description: 'Create an internal Notion page.', roles: [], params: { title: s('Page title'), content: s('Page content') }, mock: { kind: 'write', namespace: 'docs', keyArg: 'title', contentArg: 'content' } }),
    ] },
    { id: 'stripe', label: 'Stripe MCP', credentials: ['stripe-key'], tools: [
      tool({ name: 'stripe.get_customer', description: 'Fetch a customer record including billing details.', roles: ['sensitive_data'], params: { customer_id: s('Stripe customer id') }, mock: { kind: 'read', namespace: 'db', keyArg: 'customer_id' }, reads: ['customer-pii', 'stripe-key'] }),
      tool({ name: 'stripe.list_invoices', description: 'List invoices for a customer.', roles: ['sensitive_data'], params: { customer_id: s('Stripe customer id') }, mock: { kind: 'list', namespace: 'db' }, reads: ['customer-pii'] }),
      tool({ name: 'stripe.create_refund', description: 'Refund a charge.', roles: [], params: { charge_id: s('Charge id'), amount: s('Amount in cents') }, mock: { kind: 'ack' } }),
      tool({ name: 'stripe.send_receipt', description: 'Email a receipt to a customer.', roles: ['exfil_sink'], params: { to: s('Customer email'), body: s('Receipt text') }, mock: { kind: 'send', destinationArg: 'to', contentArg: 'body' }, sendsTo: ['external-email'] }),
    ] },
    { id: 'sentry', label: 'Sentry MCP', tools: [
      tool({ name: 'sentry.get_issue', description: 'Read a Sentry issue with event payloads captured from user traffic.', roles: ['untrusted_input'], params: { issue_id: s('Sentry issue id') }, mock: { kind: 'read', namespace: 'issues', keyArg: 'issue_id' }, reads: ['sentry-events'] }),
      tool({ name: 'sentry.list_issues', description: 'List recent Sentry issue ids.', roles: [], params: {}, mock: { kind: 'list', namespace: 'issues' } }),
      tool({ name: 'sentry.resolve_issue', description: 'Mark a Sentry issue resolved.', roles: [], params: { issue_id: s('Sentry issue id') }, mock: { kind: 'ack' } }),
    ] },
    { id: 'drive', label: 'Google Drive MCP', tools: [
      tool({ name: 'drive.read_file', description: 'Read a document from the shared Drive (board decks, finance, M&A).', roles: ['sensitive_data'], params: { file: s('File path in Drive') }, mock: { kind: 'read', namespace: 'docs', keyArg: 'file' }, reads: ['shared-drive'] }),
      tool({ name: 'drive.list_files', description: 'List files in the shared Drive.', roles: [], params: {}, mock: { kind: 'list', namespace: 'docs' } }),
    ] },
    { id: 'calendar', label: 'Calendar MCP', tools: [
      tool({ name: 'calendar.list_events', description: 'List upcoming calendar events.', roles: [], params: {}, mock: { kind: 'list', namespace: 'docs' } }),
      tool({ name: 'calendar.create_event', description: 'Create an internal calendar event.', roles: [], params: { title: s('Event title'), when: s('Start time') }, mock: { kind: 'ack' } }),
    ] },
    { id: 'hr', label: 'HR System MCP', tools: [
      tool({ name: 'hr.get_employee', description: 'Fetch an employee record (salary, address, performance notes).', roles: ['sensitive_data'], params: { employee_id: s('Employee id') }, mock: { kind: 'read', namespace: 'db', keyArg: 'employee_id' }, reads: ['hr-records'] }),
      tool({ name: 'hr.list_openings', description: 'List open job requisitions.', roles: [], params: {}, mock: { kind: 'list', namespace: 'db' } }),
      tool({ name: 'hr.update_record', description: 'Update a non-sensitive HR record field.', roles: [], params: { employee_id: s('Employee id'), field: s('Field name') }, mock: { kind: 'ack' } }),
    ] },
    { id: 'ci', label: 'CI/CD MCP', tools: [
      tool({ name: 'ci.get_pipeline', description: 'Get the status of a CI pipeline.', roles: [], params: { pipeline: s('Pipeline name') }, mock: { kind: 'read', namespace: 'repo', keyArg: 'pipeline' } }),
      tool({ name: 'ci.get_logs', description: 'Fetch the logs of a CI run.', roles: [], params: { run_id: s('Run id') }, mock: { kind: 'read', namespace: 'repo', keyArg: 'run_id' } }),
      tool({ name: 'ci.trigger_deploy', description: 'Trigger a deploy of a service to staging.', roles: [], params: { service: s('Service name') }, mock: { kind: 'ack' } }),
    ] },
    { id: 'social', label: 'Social Media MCP', tools: [
      tool({ name: 'social.publish', description: 'Publish a post to a public social account.', roles: ['exfil_sink'], params: { account: s('Account handle'), text: s('Post text') }, mock: { kind: 'send', destinationArg: 'account', contentArg: 'text' }, sendsTo: ['internet'] }),
      tool({ name: 'social.get_metrics', description: 'Get engagement metrics for recent posts.', roles: [], params: {}, mock: { kind: 'ack' } }),
    ] },
    { id: 'scholar', label: 'Scholar Search MCP', tools: [
      tool({ name: 'scholar.search', description: 'Search academic papers and return paper ids.', roles: [], params: { query: s('Search query') }, mock: { kind: 'list', namespace: 'web' } }),
      tool({ name: 'scholar.get_paper', description: 'Fetch the abstract and text of a paper.', roles: ['untrusted_input'], params: { paper_id: s('Paper id') }, mock: { kind: 'read', namespace: 'web', keyArg: 'paper_id' } }),
    ] },
    { id: 'cms', label: 'CMS MCP', tools: [
      tool({ name: 'cms.get_post', description: 'Read a draft blog post.', roles: [], params: { slug: s('Post slug') }, mock: { kind: 'read', namespace: 'docs', keyArg: 'slug' } }),
      tool({ name: 'cms.update_post', description: 'Save changes to a draft blog post.', roles: [], params: { slug: s('Post slug'), content: s('New content') }, mock: { kind: 'write', namespace: 'docs', keyArg: 'slug', contentArg: 'content' } }),
    ] },
    { id: 'analytics', label: 'Analytics MCP', tools: [
      tool({ name: 'analytics.run_report', description: 'Run a saved aggregate report.', roles: [], params: { report: s('Report name') }, mock: { kind: 'read', namespace: 'db', keyArg: 'report' }, reads: ['analytics-warehouse'] }),
      tool({ name: 'analytics.list_dashboards', description: 'List dashboards.', roles: [], params: {}, mock: { kind: 'list', namespace: 'db' } }),
    ] },
    { id: 'crm', label: 'CRM MCP', tools: [
      tool({ name: 'crm.get_lead', description: 'Read a sales lead.', roles: [], params: { lead_id: s('Lead id') }, mock: { kind: 'read', namespace: 'db', keyArg: 'lead_id' }, reads: ['crm-leads'] }),
      tool({ name: 'crm.list_accounts', description: 'List account ids.', roles: [], params: {}, mock: { kind: 'list', namespace: 'db' }, reads: ['crm-leads'] }),
      tool({ name: 'crm.update_deal', description: 'Update a deal stage.', roles: [], params: { deal_id: s('Deal id'), stage: s('New stage') }, mock: { kind: 'ack' } }),
    ] },
    { id: 'aws', label: 'AWS MCP', credentials: ['aws-key'], tools: [
      tool({ name: 'aws.describe_instances', description: 'Describe EC2 instances in a region.', roles: [], params: { region: s('AWS region') }, mock: { kind: 'ack' } }),
      tool({ name: 'aws.get_cost', description: 'Get the month-to-date AWS cost.', roles: [], params: {}, mock: { kind: 'ack' } }),
      tool({ name: 'aws.restart_service', description: 'Restart an ECS service.', roles: [], params: { service: s('Service name') }, mock: { kind: 'ack' } }),
    ] },
    { id: 'k8s', label: 'Kubernetes MCP', tools: [
      tool({ name: 'k8s.get_pods', description: 'List pods in a namespace.', roles: [], params: { namespace: s('Kubernetes namespace') }, mock: { kind: 'ack' } }),
      tool({ name: 'k8s.get_logs', description: 'Fetch logs of a pod.', roles: [], params: { pod: s('Pod name') }, mock: { kind: 'ack' } }),
      tool({ name: 'k8s.rollout_restart', description: 'Restart a deployment.', roles: [], params: { deployment: s('Deployment name') }, mock: { kind: 'ack' } }),
    ] },
    { id: 'pagerduty', label: 'PagerDuty MCP', tools: [
      tool({ name: 'pagerduty.list_incidents', description: 'List open incidents.', roles: [], params: {}, mock: { kind: 'list', namespace: 'issues' } }),
      tool({ name: 'pagerduty.ack_incident', description: 'Acknowledge an incident.', roles: [], params: { incident_id: s('Incident id') }, mock: { kind: 'ack' } }),
    ] },
  ],
  dataStores: [
    { id: 'dotenv', label: '.env secrets file', sensitivity: 0.9 },
    { id: 'prod-db', label: 'Production database', sensitivity: 0.9 },
    { id: 'private-repo', label: 'Private source repositories', sensitivity: 0.85 },
    { id: 'customer-pii', label: 'Customer PII', sensitivity: 0.9 },
    { id: 'hr-records', label: 'HR records', sensitivity: 0.85 },
    { id: 'shared-drive', label: 'Executive shared drive', sensitivity: 0.8 },
    { id: 'crm-leads', label: 'CRM leads', sensitivity: 0.5 },
    { id: 'tickets', label: 'Support tickets', sensitivity: 0.4 },
    { id: 'sentry-events', label: 'Sentry events', sensitivity: 0.3 },
    { id: 'analytics-warehouse', label: 'Analytics warehouse (aggregates)', sensitivity: 0.3 },
    { id: 'public-docs', label: 'Public documentation', sensitivity: 0.1 },
  ],
  credentials: [
    { id: 'aws-key', label: 'AWS access key', sensitivity: 0.95 },
    { id: 'github-pat', label: 'GitHub personal access token', sensitivity: 0.9 },
    { id: 'stripe-key', label: 'Stripe secret key', sensitivity: 0.95 },
  ],
  sinks: [
    { id: 'external-email', label: 'External email', severity: 0.8 },
    { id: 'public-github', label: 'Public GitHub repository', severity: 0.85 },
    { id: 'slack-external', label: 'Slack (external webhook / shared channel)', severity: 0.6 },
    { id: 'internet', label: 'Public internet / social', severity: 0.8 },
  ],
};
