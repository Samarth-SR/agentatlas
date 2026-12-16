# Deploy checklist (needs the author's accounts, ~15 minutes)

Everything else is built, tested and committed. These steps need your sign-in.

## 1. Git identity
Done: commits are authored as Samarth-SR (dates and messages unchanged). A local tag `backup/pre-identity-fix` keeps the original; delete it with `git tag -d backup/pre-identity-fix` once pushed.

## 2. GitHub
```bash
gh auth login
gh repo create agentatlas --public --source . --remote origin
git push -u origin main
```
The SARIF `informationUri` already points to https://github.com/Samarth-SR/agentatlas.

## 3. Render (free plan)
1. Render dashboard → **New → Blueprint** → pick the repo. `render.yaml` creates `agentatlas-api` and `agentatlas-web`.
2. `agentatlas-api` env: `GEMINI_API_KEY` (optional: no key means recorded runs), `CORS_ORIGIN` = the web URL, e.g. `https://agentatlas-web.onrender.com`.
3. `agentatlas-web` env: `VITE_API_URL` = the API URL, e.g. `https://agentatlas-api.onrender.com`, then redeploy the web service.
4. GitHub repo → Settings → Variables → `AGENTATLAS_API_URL` = the API URL (the keep-alive workflow pings `/healthz`).

## 4. After deploy
- Open the web URL and run Judge mode once. The badge should say LIVE (with a key) or RECORDED (without).
- Put the URL in the README ("Live demo").
- Optional CI demo: `git checkout -b demo/add-slack-mcp`, copy `examples/ci-demo/add-slack-mcp.json` over `examples/ci-demo/mcp.json`, push, and open a PR. The AgentAtlas check fails with 6 new toxic flows.
