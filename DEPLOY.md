# Deploy (Neon + Render + Vercel)

1. **Neon** – `neon deploy` (already done for project `aged-feather-89233715`). It writes `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` to `.env.local` (git-ignored). Tables are created on first API start.
2. **Render** – New > Blueprint > pick this repo and branch. When asked, paste `DATABASE_URL`, `DATABASE_URL_UNPOOLED` (from `.env.local`) and `GOOGLE_API_KEY`. Service name `aqg-api`; check `https://aqg-api.onrender.com/health`.
3. **Vercel** – project root `frontend/`, env `NEXT_PUBLIC_API_URL=https://aqg-api.onrender.com`, then redeploy. If Vercel shows a login wall, disable Settings > Deployment Protection.
4. Rotate any key that was ever pasted into a chat.
