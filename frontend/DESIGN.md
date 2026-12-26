# InfluencerBridge — Design System (Phase 6C)

## 1. Visual Philosophy
A refined, **Low-Glare Studio Dark** default marketplace designed for long browsing sessions without visual fatigue, paired with a calm **Soft-Light** stone theme (never pure `#FFFFFF` canvas). High hierarchy, generous breathing room, crisp hairlines, and zero single-screen clutter.

## 2. Color Tokens
### Studio Dark (Default — `html.dark`)
- Canvas: `#090D16`
- Elevated Card / Surface: `#111827`
- Inset / Input Surface: `#0F172A`
- Hairline Border: `rgba(255, 255, 255, 0.08)`
- Primary Text: `#F8FAFC`
- Secondary Text: `#CBD5E1`
- Muted Text: `#64748B`
- Electric Indigo Accent: `#6366F1` → `#4F46E5`
- Verified / Fast Reply / WhatsApp Emerald: `#10B981`
- AI Glow Violet: `#8B5CF6`
- Amber Warning: `#F59E0B`
- Destructive Red: `#EF4444`

### Soft-Light (`html:not(.dark)`)
- Canvas: `#F1F5F9` (soft stone)
- Card / Surface: `#FFFFFF`
- Inset / Input Surface: `#F8FAFC`
- Border: `#E2E8F0`
- Primary Text: `#0F172A`
- Secondary Text: `#334155`
- Muted Text: `#64748B`
- Electric Indigo Accent: `#4F46E5` → `#4338CA`
- Emerald: `#059669`
- Violet AI: `#7C3AED`

## 3. Typography
- **Display & KPI Numerals:** `Outfit` (600, 700, 800) with `.tabular-nums` for reach, INR pricing, and response stats.
- **UI & Body Copy:** `Plus Jakarta Sans` (400, 500, 600, 700).
- **Scale:**
  - Hero H1: `text-3xl sm:text-5xl font-bold tracking-tight`
  - Page H1: `text-2xl sm:text-3xl font-bold tracking-tight`
  - Section H2: `text-lg font-semibold`
  - Card Title: `text-base font-semibold`
  - KPI Value: `text-2xl font-bold tabular-nums`
  - Body: `text-sm leading-relaxed`
  - Micro-label: `text-[11px] uppercase tracking-wider font-medium`

## 4. Layout Architecture
- **App Shell (`MainLayout`):** Fixed collapsible Left Sidebar (`w-64` expanded / `w-20` icon rail on desktop; `Sheet` drawer on mobile) + slim sticky top bar (`h-14 backdrop-blur-xl`).
- **Auth Shell (`AuthLayout`):** Distraction-free 2-column split (brand showcase panel + centered minimal form card).
- **AI Touchpoints:**
  1. Bottom-right Floating AI Bot widget (`FloatingAiBot`) across browsing pages.
  2. Full-height conversational workspace (`/ai-chat`).
- **Marketplace Pages:**
  - Home (`/`) — Hero + 6 Featured Creators + 3-Step How It Works.
  - Explore (`/explore`) — Single-row control bar + human-readable labels + right-side Filter Drawer + 3-column Creator Card grid.
  - Creator Profile (`/creators/:id`) — Spacious 2-column profile with `sticky top-20` action panel.
