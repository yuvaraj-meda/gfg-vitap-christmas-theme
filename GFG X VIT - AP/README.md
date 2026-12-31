# GFG × VIT-AP — Winter Edition 2026

A creative Christmas-themed redesign & full-stack rebuild of the official **GeeksforGeeks Student Chapter at VIT-AP** website (`GFGVITAP/website`), inspired by the editorial modularity and sharp typography of **PP® Fragment**.

## Highlights

- **PP® Fragment × Winter Editorial UI**: Local **Clash Display** + **Instrument Serif** + **JetBrains Mono** typography, numbered fragment bento cards, architectural hairline borders, marquee tickers, and the **official GeeksforGeeks SVG logo** (`public/assets/gfg-logo.svg`).
- **Three.js + Poly Haven 3D Hero**: Floating frosted-glass winter ornament, orbital gold rings, stylized pines, 3D snowfall, and undulating snowy horizon using real CC0 **Poly Haven** assets:
  - `winter_evening_1k.hdr` (physically based HDRI reflections via `RGBELoader`)
  - `snow_02` PBR textures (`snow_diff.jpg`, `snow_rough.jpg`, `snow_nor.jpg`)
- **Interactive Claude-Style Snow on Cards**: Every `.snow-card` has a live 1D heightfield snowdrift cap along its top edge. Hovering, touching, or dragging across a card physically brushes snow into airborne puffs that slowly re-accumulate. Includes `CALM / FLURRY / BLIZZARD` toggle and a Snowglobe Shake button (`✦`).
- **Interactive Santa & Reindeer Sleigh**: Click or touch anywhere on the page and Santa banks through the air in a curved **GSAP** arc leaving golden sparkles and snow puffs, landing right on the element you touched with a bouncy touchdown and a persistent landing counter.
- **Smooth Motion**: **Lenis** inertia scrolling synchronized with **GSAP + ScrollTrigger**.
- **Full-Stack Backend (`server.py`)**: Async **Starlette + Uvicorn + SQLite** API powering live event filtering & registrations (with digital entry pass codes), all **23 real chapter members** with search/department filtering & profile drawer, recruiting roles & applications, contact desk messages, newsletter subscriptions, Santa landing telemetry, and a passcode-protected **Admin Console Drawer**.

## Running Locally

```powershell
python server.py
```

Open `http://localhost:8000`.

- **Admin Console passcode** (default): `gfg-winter-2026` (override via `GFG_ADMIN_PASS` env var).
- Database file is auto-created and seeded at `data/gfg_vitap.db`.

## API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Live chapter stats |
| `GET` | `/api/events` | List/filter events with seat counts |
| `POST` | `/api/events/{id}/register` | Register & issue digital entry pass |
| `GET` | `/api/team` | Filter/search real chapter members |
| `GET` | `/api/roles` | Open recruiting positions |
| `POST` | `/api/applications` | Submit chapter application |
| `POST` | `/api/contact` | Save contact desk message |
| `POST` | `/api/newsletter` | Subscribe to winter dispatch |
| `GET` | `/api/gallery` | Flashback archive photos |
| `POST` | `/api/santa/visit` | Increment persistent Santa landing count |
| `POST` | `/api/admin/login` | Authenticate Admin Console |
| `GET` | `/api/admin/overview` | View regs, apps, messages, subscribers |
| `POST` / `DELETE` | `/api/events` / `/api/events/{id}` | Create/delete events (admin) |

## Cleaned Up From Original Repo

- Removed hundreds of hardcoded `0/1` binary `dial-item` spam elements, `Lorem ipsum` copy, broken `---` empty department placeholders, leftover `<p>Wooooooooooooooooooooow</p>` debug text, dead missing image references, and hardcoded EmailJS credentials.
