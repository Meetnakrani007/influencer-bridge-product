# Project Rules: Influencer-Business Matchmaking Platform

## Monorepo Architecture (Strict)
- `frontend/`: React + Vite + Tailwind CSS v4 (`@tailwindcss/vite`). Organized into `components/`, `layouts/`, `pages/`, `routes/`, `context/`, `hooks/`, `services/`, `constants/`, `utils/`, and `assets/`.
- `backend/`: Node.js + Express (ESM `"type": "module"`) on port `5002`. Handles Auth, ₹999 Razorpay Pay-First Registration, Influencer Profiles, Redis-cached filter search, Admin APIs, and BullMQ job producing. Organized into `config/`, `constants/`, `models/`, `routes/`, `controllers/`, `services/`, `middlewares/`, `validators/`, `queues/`, and `utils/`.
- `ai/`: Dedicated Node.js + Express + BullMQ Worker service (ESM `"type": "module"`) on port `5001`. Handles local ONNX embeddings (`@huggingface/transformers` with `Xenova/all-MiniLM-L6-v2`, 384 dimensions), query filter extraction, MongoDB Atlas `$vectorSearch`, closed-world threshold gating, and response adapters. Organized into `config/`, `embeddings/`, `parsers/`, `retrieval/`, `adapters/`, `templates/`, `workers/`, `routes/`, `controllers/`, and `evals/`.
- `docker-compose.yml`: Runs Redis (`redis:7-alpine`) for caching and BullMQ queues.

## Hard Product Invariants (Never Violate)
1. **No Paid LLM Calls in v1:** Never call OpenAI, Gemini, or Anthropic APIs in runtime code. All chatbot responses go through `ai/src/adapters/` (`LocalTemplateAdapter` active by default; `OpenAIAdapter` stubbed for future open-world expansion).
2. **Closed-World Threshold Gate:** Vector search queries scoring below `VECTOR_SCORE_THRESHOLD` MUST return a clean "no matching influencers found" fallback—never fabricate profiles.
3. **Strict Pay-First Public Influencer Registration (₹999) + Admin Bypass:** Unpaid public self-registrations MUST NEVER be created in `users` or `influencer_profiles` (always stage in `pending_registrations` with 24h TTL and commit only after verified Razorpay signature/webhook with `registrationSource: "PAID_999"`). However, authenticated `ADMIN` users ARE allowed to directly create or bulk-import influencers without payment verification (`paymentId: null`, `registrationSource: "ADMIN_DIRECT"` or `"ADMIN_BULK_IMPORT"`).
4. **No Geolocation / GPS:** Never store latitude/longitude or `2dsphere` indexes. Use `location.city`, `location.state`, and optional `location.serviceableCities` (lowercase strings).
5. **Optional Contacts & Non-Blocking Outreach:** Influencers share at least one contact method (`whatsappNumber`, `phoneNumber`, `businessEmail`, `instagramDmUrl`, or `managerContact`). Direct reachout (e.g., pre-filled `wa.me` link) must never be blocked by `outreach_leads` logging.
6. **50,000+ Scale Discipline:** Always use MongoDB Atlas `$vectorSearch` pre-filters (`isActive`, `location.city`, `serviceableCities`, `maxFollowers`, `promotionModes`), never load full collections into memory, and never expose `profileEmbedding` arrays in API responses (`select: false`).
7. **Business-Only Chat & DB Purge Safety:** Never save abusive, profane, or harmful chat messages to MongoDB—reject them pre-save (`400`) with zero-cost deterministic moderation and record a strike. Reported harmful messages confirmed by moderation MUST be permanently deleted from `messages` (`deleteOne`) and replaced in previews with `[Message removed by moderation]`.
8. **24-Hour Chat Discipline & Response Metrics:** Influencers control chat unlock mode (`INSTANT` vs `AFTER_ACCEPT`). While awaiting an influencer's reply, a user cannot spam consecutive messages and may send only 1 follow-up after 24 hours (`CHAT_FOLLOWUP_COOLDOWN_HOURS`). Track influencer response speed (`responseStats.avgResponseHours`) to show trust badges (e.g., "Typically responds within 24 hrs").

## Coding & Verification Standards
- Validate all incoming payloads with Zod.
- Keep `backend/` and `ai/` cleanly separated; `backend/` communicates with `ai/` via internal HTTP (`AI_SERVICE_URL` + shared `INTERNAL_API_KEY`) and BullMQ over Redis.
- Verify builds and health checks before reporting any phase complete.