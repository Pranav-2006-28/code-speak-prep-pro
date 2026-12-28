# Interview Ace — Deployment Guide

## Option 1: Vercel (Frontend) + Render (Backend) + MongoDB Atlas

### 1. Database — MongoDB Atlas
1. Create a free M0 cluster at MongoDB Atlas.
2. Create a database user and password.
3. Add network access rule (`0.0.0.0/0` or your Render outbound IPs).
4. Copy the connection string into `MONGO_URI` (database name `interview-ace`).
5. Run the seed script once from your machine:
   ```bash
   cd backend
   MONGO_URI="<your-atlas-uri>" npm run seed
   ```

### 2. Backend — Render
1. Push this repository to GitHub (named `interview-ace`).
2. Create a new **Blueprint** or **Web Service** on Render pointing to `render.yaml` (`rootDir: backend`).
3. Configure environment variables in Render Dashboard:
   - `NODE_ENV=production`
   - `PORT=10000`
   - `MONGO_URI=<atlas-connection-string>`
   - `JWT_ACCESS_SECRET=<random 64-hex string>`
   - `JWT_REFRESH_SECRET=<different random 64-hex string>`
   - `FRONTEND_URL=https://your-app.vercel.app` (supports comma-separated origins)
   - `PISTON_URL=https://emkc.org/api/v2/piston` (or your self-hosted Piston URL)
   - Optional: `GEMINI_API_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
4. Verify deployment health check:
   ```bash
   curl https://<your-backend>.onrender.com/health
   ```
   Confirm `"status": "ok"` and `"database": "connected"`.

### 3. Frontend — Vercel
1. Import the GitHub repository into Vercel.
2. Framework preset: **Vite** (`buildCommand: npm run build`, `outputDirectory: dist`).
3. `vercel.json` is pre-configured with SPA rewrites and security headers.
4. Set environment variables:
   - `VITE_API_URL=https://<your-backend>.onrender.com/api`
   - `VITE_USE_MOCK_API=false`
5. Deploy and verify login, DSA problems, refresh routing (e.g. direct load on `/problems`), and API calls.

---

## Option 2: Self-Hosted Docker Compose
```bash
cp backend/.env.example backend/.env
# Fill JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, and optional API keys
docker compose up -d --build
```
Verify:
- `http://localhost:8080` → Frontend (Nginx proxies `/api/` and `/health` to backend)
- `http://localhost:5000/health` → Backend health check

---

## Renaming the Remote GitHub Repository (Manual Steps)

No Git remote is currently configured in this local workspace (`git remote -v` is empty). To publish and rename on GitHub:

1. If you already have an existing GitHub repo named `interviewverse-ai` (or similar):
   - Go to **GitHub → Repository → Settings → General → Repository name**
   - Change the name to `interview-ace` and click **Rename**.
2. Connect/update your local Git remote:
   ```bash
   git remote add origin https://github.com/<your-username>/interview-ace.git
   # or if origin already exists:
   git remote set-url origin https://github.com/<your-username>/interview-ace.git
   git remote -v
   ```
3. Before committing/pushing, **untrack `.env`** so secrets are never pushed:
   ```bash
   git rm --cached .env
   git status
   ```
   (The updated `.gitignore` already ignores `.env` and `backend/.env`.)

---

## Pre-Production Security Checklist
- [ ] Rotate any secrets that may have been present in local `.env` files before pushing publicly.
- [ ] Ensure `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are strong, unique, random 32+ byte values.
- [ ] Set `FRONTEND_URL` to exact production HTTPS origin(s).
- [ ] Configure a self-hosted Piston sandbox if public Piston rate-limits or blocks traffic.
- [ ] Monitor `GET /health` with an uptime monitor.
- [ ] Consider pinning `@types/express` to `^4.17.21` to match Express 4.x.
