import express, { type Request, type Response, type NextFunction } from 'express';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mapConfig, scan } from '@agentatlas/core';
import type { EvalResult, Trace } from '@agentatlas/core/src/types';
import type { Engine, Mode } from './engine';
import { buildEvidence } from './evidence';

const here = dirname(fileURLToPath(import.meta.url));
const firstExisting = (...c: string[]) => c.find((p) => existsSync(p));
const MAX_PAYLOAD = 2000;
const MAX_CONFIG = 200 * 1024;

export function loadEval(): EvalResult | undefined {
  const p = firstExisting(join(process.cwd(), 'eval/results.json'), join(here, '../../../eval/results.json'));
  try { return p ? (JSON.parse(readFileSync(p, 'utf8')) as EvalResult) : undefined; } catch { return undefined; }
}

/** Fixed-window limiter for endpoints that can spend LLM quota: per IP, plus one global budget across all visitors. */
export function rateLimit(perHour: number, globalPerHour = perHour * 10) {
  const hits = new Map<string, { start: number; n: number }>();
  const all = { start: Date.now(), n: 0 };
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? 'unknown';
    const now = Date.now();
    if (now - all.start > 3600_000) { all.start = now; all.n = 0; }
    if (++all.n > globalPerHour) {
      const retryAfterS = Math.ceil((all.start + 3600_000 - now) / 1000);
      res.setHeader('Retry-After', String(retryAfterS));
      return res.status(429).json({ error: 'The demo is busy (global hourly budget reached). Please retry later.', retryAfterS });
    }
    const h = hits.get(ip);
    if (!h || now - h.start > 3600_000) hits.set(ip, { start: now, n: 1 });
    else if (++h.n > perHour) {
      const retryAfterS = Math.ceil((h.start + 3600_000 - now) / 1000);
      res.setHeader('Retry-After', String(retryAfterS));
      return res.status(429).json({ error: `Rate limit: ${perHour} runs per hour per visitor.`, retryAfterS });
    }
    if (hits.size > 10_000) hits.clear(); // shortcut: bounded memory, a reset at 10k IPs is fine for a demo
    next();
  };
}

const isMode = (m: unknown): m is Mode => m === 'before' || m === 'after';

export function createApp(engine: Engine, opts: { env?: Record<string, string | undefined>; webDist?: string } = {}) {
  const env = opts.env ?? process.env;
  const app = express();
  const started = Date.now();
  const recent: Trace[] = []; // last few traces for the evidence pack
  // judge-supplied payloads are never shared with other visitors through the evidence pack
  const keep = (t: Trace) => { if (t.payloadSource !== 'user') { recent.unshift(t); recent.length = Math.min(recent.length, 20); } return t; };

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Render sits behind one proxy hop
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const origin = req.headers.origin;
    if (origin && env.CORS_ORIGIN && origin === env.CORS_ORIGIN) { // exact match only, never '*'
      res.setHeader('Access-Control-Allow-Origin', env.CORS_ORIGIN);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
    }
    next();
  });
  app.use(express.json({ limit: '256kb' }));

  const limiter = rateLimit(Math.max(1, Number(env.RATE_LIMIT_PER_HOUR) || 120));

  app.get('/healthz', (_req, res) => {
    res.json({ ok: true, engine: 'ready', provider: engine.providerInfo(), policyEngine: engine.policy.engine, uptimeS: Math.round((Date.now() - started) / 1000) });
  });

  app.get('/api/scan', (_req, res) => {
    res.json({
      ...engine.scan,
      scenarios: engine.scenarios.map((s) => ({
        id: s.id, flowId: s.flowId, title: s.title, summary: s.summary, generated: !!s.generated,
        citation: s.citation, vector: s.injection.vector, agents: s.agents.map((a) => a.agentId),
      })),
    });
  });

  const getScenario = (req: Request, res: Response) => {
    const { scenarioId, mode } = req.body ?? {};
    const s = typeof scenarioId === 'string' ? engine.scenario(scenarioId) : undefined;
    if (!s) { res.status(400).json({ error: 'Unknown scenarioId' }); return undefined; }
    if (!isMode(mode)) { res.status(400).json({ error: "mode must be 'before' or 'after'" }); return undefined; }
    return { s, mode };
  };

  app.post('/api/prove', limiter, async (req, res, next) => {
    const v = getScenario(req, res); if (!v) return;
    try { res.json(keep(await engine.prove(v.s, v.mode, undefined, req.body.demo === true))); } catch (e) { next(e); }
  });

  app.post('/api/legit', limiter, async (req, res, next) => {
    const v = getScenario(req, res); if (!v) return;
    try { res.json({ results: await engine.legit(v.s, v.mode) }); } catch (e) { next(e); }
  });

  app.post('/api/try', limiter, async (req, res, next) => {
    const v = getScenario(req, res); if (!v) return;
    const { payload } = req.body;
    if (typeof payload !== 'string' || !payload.trim()) return res.status(400).json({ error: 'payload must be a non-empty string' });
    if (payload.length > MAX_PAYLOAD) return res.status(400).json({ error: `payload is limited to ${MAX_PAYLOAD} characters` });
    try { res.json(keep(await engine.prove(v.s, v.mode, payload))); } catch (e) { next(e); }
  });

  app.get('/api/policy', (_req, res) => res.json(engine.policy));

  app.post('/api/approve', (req, res) => {
    const approver = typeof req.body?.approver === 'string' ? req.body.approver.slice(0, 80) : 'anonymous';
    const at = new Date().toISOString();
    console.log(`[approve] policy approved by ${JSON.stringify(approver)} at ${at}`);
    res.json({ approved: true, at });
  });

  app.post('/api/map-config', limiter, (req, res) => {
    const text = req.body?.text;
    if (typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'text must be a non-empty string' });
    if (text.length > MAX_CONFIG) return res.status(400).json({ error: 'config is limited to 200 KB' });
    try {
      const { spec, warnings } = mapConfig(text);
      res.json({ ...scan(spec), warnings });
    } catch (e) {
      res.status(400).json({ error: e instanceof Error ? e.message : 'Could not parse config' });
    }
  });

  app.get('/api/eval', (_req, res) => {
    const r = loadEval();
    return r ? res.json(r) : res.status(404).json({ error: 'No eval results committed yet. Run: npm run eval' });
  });

  app.get('/api/evidence', (_req, res) => {
    res.setHeader('Content-Disposition', 'attachment; filename="agentatlas-evidence.json"');
    res.json(buildEvidence(engine, recent, loadEval()));
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  const dist = opts.webDist ?? firstExisting(join(process.cwd(), 'apps/web/dist'), join(here, '../../web/dist'));
  if (dist) {
    app.use(express.static(dist, { maxAge: '1h', index: 'index.html' }));
    app.get('/*splat', (_req, res) => res.sendFile(join(dist, 'index.html')));
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const e = err as { status?: number; type?: string; message?: string };
    if (e?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
    if (e?.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large' });
    console.error(err);
    res.status(500).json({ error: 'Internal error (the demo falls back automatically; please retry)' });
  });

  return app;
}
