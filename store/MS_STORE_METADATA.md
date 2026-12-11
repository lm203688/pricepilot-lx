# PricePilot — Microsoft Store Metadata (EN)

> All user-visible store copy is English. Product name: **PricePilot**. Publisher: **LxStudio**.

## Identity

| Field | Value |
|---|---|
| Product name | PricePilot — Local competitor price comparison and repricing suggestions |
| Publisher | LxStudio |
| Category | Business |
| Age rating | Everyone (E) — no adult content, no data collection beyond local processing |
| Primary language | English (United States) |
| Price tier | Free with optional one-time Pro upgrade ($24 one-time) via Paddle (out-of-band) |

## PWABuilder inputs

| Field | Value |
|---|---|
| App URL | https://lm203688.github.io/pricepilot-lx/ |
| Web manifest URL | https://lm203688.github.io/pricepilot-lx/manifest.webmanifest |
| Package name | com.lxstudio.pricepilot |
| Publisher display name | LxStudio |
| Support URL | https://lm203688.github.io/pricepilot-lx/ |

## Short description (59 chars, limit 100)

> Local competitor price comparison and repricing suggestions

## Long description

Paste competitor price data (CSV or a manual list) into a local price book, track changes per SKU, and get repricing suggestions with your own key. Export the repricing list and an ICS recheck reminder. No servers, no accounts, no telemetry.

**Everything is stored on your device.** No servers, no accounts, no telemetry. AI features use your own key (Google Gemini); requests go directly from your app to that provider — we are not in the middle.

**Free** — no account, no sign-up:
- Price book for up to 10 SKUs + manual comparison
- up to 20 AI repricing suggestions per month

**Pro (one-time, via Paddle)**: Everything in Free, no monthly limits ($24 once).

**FAQ**

- **Does it fetch prices automatically?** No. v1 keeps you in control: you paste or enter competitor prices yourself. It does not connect to marketplace accounts.
- **Where is my price book stored?** On your device in IndexedDB. Nothing is uploaded to us; AI sends only the current SKU context from your browser to your provider.
- **Does it use AI?** Optionally — repricing suggestions with your own Gemini key. Requests go directly from your browser to Google; we are not in the middle.
- **What does Pro cost?** $24 one-time, no subscription.

## Keywords (8)

price, pricing, competitor, repricing, ecommerce, amazon seller, etsy, margin

## Screenshots (1920×1080, English captions — CAPTURE ON A REAL DEVICE BEFORE SUBMITTING)

| File | Caption |
|---|---|
| `screenshots/01-shot1.png` | Paste or enter competitor prices per SKU (CSV or manual) |
| `screenshots/02-shot2.png` | Price book with change tracking per SKU (current vs previous) |
| `screenshots/03-shot3.png` | Competitor low/high range per SKU |
| `screenshots/04-shot4.png` | AI repricing suggestion from your own key (price, reason) |
| `screenshots/05-shot5.png` | Export the repricing list as CSV |

## Icons

- 44×44 (store), 50×50, 120×120, 192×192, 512×512 (repo `icons/`, all generated at assembly).
- Design: product icon glyph, no text.

## Legal / privacy URLs (live)

- Privacy policy: https://lm203688.github.io/pricepilot-lx/pages/privacy.html
- Terms of service: https://lm203688.github.io/pricepilot-lx/pages/terms.html
- Refund policy: https://lm203688.github.io/pricepilot-lx/pages/refund.html

## Release notes

v1.0.0 initial release.

## Open item — out-of-band Paddle (O3)

The Pro upgrade is purchased through **Paddle** (out-of-band checkout), not Microsoft IAP. This path is validated live on PicPress Pro and TextLoom (both MSIX + out-of-band Paddle). If certification flags in-app payments, submit the free-tier store build and keep the PWA (with Paddle Pro) as the full version.
