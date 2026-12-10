# HealthMate AI — Personal Healthcare & Fitness Companion

HealthMate AI is an intelligent, multilingual personal health, nutrition, hydration, workout, and wellness companion designed for Indian and international users.

## Architecture Overview

- **Frontend (`src/pages/`, `src/components/`, `src/context/`)**: React 19 + TypeScript + Tailwind CSS v4 + Recharts + jsPDF + Lucide icons across 19 views with a Dual-Theme Glassmorphism System (**Dark**, **Light**, and **System** modes persisted to `localStorage` and PostgreSQL) and **12-language** UI + RTL support (`en-IN`, `te-IN`, `hi-IN`, `ta-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `bn-IN`, `gu-IN`, `pa-IN`, `or-IN`, `ur-IN`).
- **Backend (`server.ts`, `src/server/`)**: Express + TypeScript REST API with rate limiting, scrypt password hashing, Firebase Admin + HMAC-SHA256 bearer session verification, strict per-user data isolation, audit logging, on-demand translation (`/api/translate`), reminder snoozing (`/api/notifications/:id/snooze`), preference controls (`PATCH /api/preferences/settings`), and a 16-agent Multi-Agent Coordinator (`src/server/agents.ts`) powered by `@google/genai` (`gemini-4-hydrogen`).
- **Database (`src/db/`)**: Cloud SQL PostgreSQL (`asia-southeast1`) with Drizzle ORM covering users, health profiles, goals, allergies, verified IFCT/USDA food & protein composition data, meal plans, food scans, workout schedules, set/weight overload logs, hydration, 35+ exercises, walking, sleep, conversations, personal AI memory, lab report interpretations, reminders (with quiet hours & snooze), reports, and consent/audit logs.

## Verified Nutritional, Multilingual & Safety Principles

- Meal nutrition, food scans, and recipe macros are calculated exclusively from verified database records (`IFCT 2017 / ICMR-NIN` and `USDA FoodData Central`) and validated with Zod schemas.
- Hydration targets adapt to weight, activity, and climate—and enforce explicit medical cautions when kidney, heart, or fluid-restricted conditions are present.
- Emergency triage uses reviewed static medical safety templates (`REVIEWED_EMERGENCY_GUIDANCE`) across all 12 supported languages, enforces a personalization pause toggle (`personalizationEnabled`), checks measurement freshness, and never diagnoses diseases or alters prescribed medications.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables in your secrets panel or local environment (see `.env.example` for `GEMINI_API_KEY` and `APP_URL`, plus Cloud SQL PostgreSQL connection settings).
3. Push database schema:
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```
4. Run automated tests:
   ```bash
   npx tsx --test tests/healthmate.test.ts
   ```
5. Start development server on port `3000`:
   ```bash
   npm run dev
   ```
6. Build for production:
   ```bash
   npm run build
   npm start
   ```
