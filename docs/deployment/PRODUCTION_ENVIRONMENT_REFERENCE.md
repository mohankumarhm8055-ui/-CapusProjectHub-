# CampusProjectHub — Production Environment Reference

> **Security Notice:** Never commit real secret values, connection strings, or API keys to Git. Configure all secret values exclusively in your hosting provider's Environment Dashboard (Render / Netlify).

## 1. Backend Environment Variables (Render Web Service — `rootDir: backend`)

| Variable Name | Required | Production Value / Constraint | Source / Enforcement |
|---|---|---|---|
| `NODE_ENV` | Yes | `production` | `backend/src/config/env.ts` |
| `PORT` | Auto | Injected by Render (app binds `0.0.0.0:PORT`) | `backend/src/server.ts` |
| `CLIENT_URL` | Yes | `https://cumpusprojecthub.netlify.app` (comma-separated origins allowed) | `backend/src/app.ts` CORS |
| `MONGODB_URI` | Yes | MongoDB Atlas `mongodb+srv://...` URI (least-privilege user, TLS enabled) | `backend/src/config/db.ts` |
| `ALLOW_INMEMORY_FALLBACK` | Yes | `false` (ignored/disallowed in production) | `validateSecurityConfig()` |
| `JWT_SECRET` | Yes | Cryptographically random secret, **>= 32 characters** | `validateSecurityConfig()` |
| `JWT_EXPIRES_IN` | Optional | `7d` (default) | `backend/src/config/env.ts` |
| `AI_PROVIDER` | Yes | `mock` initially (`gemini` or `openai` when key provided) | `backend/src/modules/ai/ai.provider.ts` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Optional | Only when `AI_PROVIDER=gemini` (default `gemini-1.5-flash`) | `ai.provider.ts` |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | Optional | Only when `AI_PROVIDER=openai` (default `gpt-4o-mini`) | `ai.provider.ts` |
| `FACULTY_INVITE_CODE` | Optional | Controlled faculty self-signup code | `auth.service.ts` |
| `ADMIN_PROVISION_SECRET` | Optional | Controlled admin bootstrap secret | `auth.service.ts` |
| `EVIDENCE_STORAGE_DIR` | Recommended | Persistent disk mount path for uploaded evidence files | `evidence.storage.ts` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional | Institutional SMTP relay (in-app notifications remain active without SMTP) | `notification.service.ts` |
| `REMINDER_INTERVAL_MINUTES` | Optional | `15` (default) | `reminder.engine.ts` |

## 2. Frontend Environment Variables (Netlify Site — `cumpusprojecthub`)

| Variable Name | Required | Production Value / Constraint | Source / Usage |
|---|---|---|---|
| `VITE_API_BASE_URL` | Yes | Public HTTPS URL of the deployed Render backend (no trailing slash) | `src/services/sessionService.ts` |
