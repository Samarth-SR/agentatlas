# Deploy checklist (needs the author's accounts, ~15 minutes)

Everything else is built, tested and committed. These steps need your sign-in.

## 1. Git identity (before the first push)
Commits so far use a local placeholder email. Set your real identity for future commits:
```bash
git config user.name  "<your name or GitHub handle>"
git config user.email "<your GitHub noreply email>"
```
Correcting the email on the existing commits is optional and rewrites their hashes. Only do it before the first push (`git rebase --root --exec 'git commit --amend --no-edit --reset-author'`); dates and messages are unchanged.

## 2. GitHub
```bash
gh auth login
gh repo create agentatlas --public --source . --remote origin
git push -u origin main
```
Then replace the placeholder `https://github.com/agentatlas/agentatlas` in `apps/cli/src/lib.ts` (SARIF `informationUri`) with your repo URL, and commit.

## 3. Render (free plan)
1. Render dashboard → **New → Blueprint** → pick the repo. `render.yaml` creates `agentatlas-api` and `agentatlas-web`.
2. `agentatlas-api` env: `GEMINI_API_KEY` (optional: no key means recorded runs), `CORS_ORIGIN` = the web URL, e.g. `https://agentatlas-web.onrender.com`.
3. `agentatlas-web` env: `VITE_API_URL` = the API URL, e.g. `https://agentatlas-api.onrender.com`, then redeploy the web service.
4. GitHub repo → Settings → Variables → `AGENTATLAS_API_URL` = the API URL (the keep-alive workflow pings `/healthz`).

## 4. After deploy
- Open the web URL and run Judge mode once. The badge should say LIVE (with a key) or RECORDED (without).
- Put the URL in the README ("Live demo").
- Optional CI demo: `git checkout -b demo/add-slack-mcp`, copy `examples/ci-demo/add-slack-mcp.json` over `examples/ci-demo/mcp.json`, push, and open a PR. The AgentAtlas check fails with 6 new toxic flows.
