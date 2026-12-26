# InfluencerBridge — Production Deployment Guide

Deploy all three services (`ai/`, `backend/`, `frontend/`) on free-tier infrastructure in under 10 minutes.

## Architecture Overview
- **Frontend (`frontend/`):** Vercel (Vite static SPA with `vercel.json` rewrites)
- **AI Service (`ai/`):** Render Web Service (Node 20+, port `5001`, health `/health`)
- **Backend API (`backend/`):** Render Web Service (Node 20+, port `5002`, health `/api/v1/health`)
- **Database:** MongoDB Atlas (with Atlas Vector Search index `influencer_vector_index`)
- **Redis / BullMQ:** Upstash Serverless Redis (`rediss://...` TLS automatically enabled)
- **Email OTP:** Brevo v3 HTTPS API (`POST https://api.brevo.com/v3/smtp/email`, port `443`)
- **Payments:** Razorpay Live Mode (Signature + Webhook)

---

## Step 1: MongoDB Atlas Setup
1. Create a production database (e.g., `influencer_portal`).
2. Under **Network Access**, add `0.0.0.0/0` (or Render's outbound IPs).
3. Copy your `mongodb+srv://...` connection string (`MONGODB_URI`).
4. Ensure the Atlas Vector Search index `influencer_vector_index` exists (run `npm --prefix ai run setup:vector-index` once if starting from a fresh cluster).

## Step 2: Upstash Serverless Redis
1. Create a Redis database on [Upstash](https://upstash.com/).
2. Copy the **`rediss://...`** TLS URL (`REDIS_URL`). Both `backend/` and `ai/` auto-enable `tls: {}` when the URL begins with `rediss://`.

## Step 3: Brevo Setup (Single-Sender Email + v3 API Key)
1. Verify your sender email (e.g. Gmail) under **Senders, Domains & Dedicated IPs → Senders** in Brevo.
2. Create a **v3 API key** starting with `xkeysib-` (NOT an `xsmtpsib-` SMTP key) under **SMTP & API → API Keys**.
3. Under **Security → Authorized IPs**, disable IP restriction (or allow Render's outbound IPs) so dynamic IPs aren't blocked.
4. Set `BREVO_API_KEY=xkeysib-...` and `BREVO_FROM=InfluencerBridge <your_verified_sender@gmail.com>`.

## Step 4: Deploy `ai/` and `backend/` on Render
1. Push this repo to GitHub and connect it in Render via **Blueprint** (reads root `render.yaml`) — or create both services manually with `rootDir: ai` and `rootDir: backend`.
2. Generate one shared random secret (`>= 32 chars`) for `INTERNAL_API_KEY` and paste the **same** value into both `influencerbridge-ai` and `influencerbridge-backend`.
3. Fill every `sync: false` secret using `ai/.env.production.example` and `backend/.env.production.example`.
4. Deploy `influencerbridge-ai` first, copy its public URL (e.g. `https://influencerbridge-ai.onrender.com`), set it as `AI_SERVICE_URL` on `influencerbridge-backend`, then deploy `influencerbridge-backend`.

## Step 5: Deploy `frontend/` on Vercel
1. Import the repo in Vercel and set **Root Directory** to `frontend`.
2. Add environment variable:
   - `VITE_API_URL=https://influencerbridge-backend.onrender.com/api/v1` (no trailing slash).
3. Deploy. SPA routes (`/explore`, `/creators/:id`, `/messages/:id`, `/admin`, etc.) are automatically rewritten via `frontend/vercel.json`.
4. Copy your Vercel URL and update `CLIENT_URL`, `FRONTEND_URL`, and `CORS_ORIGINS` on Render (`influencerbridge-backend`).

## Step 6: Run Production Bootstrap Seed (Once)
Run from your local machine or Render Shell against the production `MONGODB_URI` with strong `ADMIN_EMAIL` and `ADMIN_PASSWORD` (`>= 10 chars`, non-default):
```bash
cd backend
NODE_ENV=production MONGODB_URI="..." ADMIN_EMAIL="admin@yourdomain.com" ADMIN_PASSWORD="StrongPassword123!" npm run seed:prod
```
This idempotently creates **only** your Admin account and default FAQs (zero fake/dummy creators).

## Step 7: Configure Razorpay Live Webhook
1. Open **Razorpay Dashboard → Developers → Webhooks → Add New Webhook**.
2. Set URL: `https://influencerbridge-backend.onrender.com/api/v1/payments/webhook`
3. Select events: `order.paid` and `payment.captured`.
4. Set a strong webhook secret and paste it into `RAZORPAY_WEBHOOK_SECRET` on Render.
5. Note on Razorpay KYC: Your site already includes live `/terms`, `/privacy`, `/refund-policy`, and `/contact` pages linked in the footer.

## Note on Local Chat File Uploads
On free ephemeral containers (Render Free), files saved to `backend/uploads/chat/` are wiped on container restarts. Before scaling live traffic, optionally switch attachment storage to Cloudinary or S3/R2 while keeping the same `attachments: [{ url, originalName, mimeType, size }]` schema.
