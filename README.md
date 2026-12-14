# IBB 3D EARTH — أرض إب ثلاثية الأبعاد

Premium 3D geographic exploration platform for **Ibb Governorate, Yemen** — real OpenStreetMap data, real DEM terrain, real 3D buildings. Arabic RTL primary, English secondary.

## Features
- Full-screen MapLibre GL JS 3D map centered on Ibb (13.95, 44.08) with pitch/bearing camera, smooth fly-to transitions
- **Real 3D buildings**: OSM footprints via Overpass API (viewport-bounded, cached), extruded with `fill-extrusion`; height from `height` tag (verified) or `building:levels × 3` (estimated, labeled)
- **Real terrain**: Terrarium DEM tiles + hillshade, 1.25× exaggeration — actual mountains/valleys of Ibb
- **Satellite**: Esri World Imagery (licensed, attributed), toggleable
- **Search**: Arabic + English, Nominatim (bounded to Ibb) + verified local district list
- **Layers**: buildings, satellite, terrain, roads, boundaries, labels, facilities, water
- **Tools**: distance/area measurement, elevation inspection (Open-Meteo), OSRM routing, geolocation, screenshot export, shareable deep links (`?lat&lng&z&p&b`), bookmarks (PostgreSQL), dark/light theme, low-perf mode
- **Districts**: 24 verified districts + 3 landmarks with real coordinates

## Data sources & attribution
- Buildings/roads/places/water: © OpenStreetMap contributors (ODbL) via Overpass API — loaded per-viewport, never faked
- Terrain: Terrarium DEM (AWS elevation tiles)
- Satellite: Esri, Maxar, Earthstar Geographics (World Imagery)
- Search: Nominatim (OSM) • Routing: OSRM • Elevation: Open-Meteo

## Known limitations (honest)
- Building heights are estimated unless OSM has a `height` tag (marked موثّق/تقديري in UI)
- Building coverage varies by neighborhood; rural areas may have sparse OSM data
- No Street View imagery is provided (none claimed)
- Governorate boundary shown as extent box — exact admin polygon depends on OSM relation availability

## Stack
Next.js 16 (App Router) • TypeScript • MapLibre GL JS • PostgreSQL + Drizzle ORM • Tailwind CSS 4

## Local dev
```bash
cp .env.example .env   # set DATABASE_URL
npm install
npx drizzle-kit push   # create tables
npm run dev
```

## Railway deployment
1. Create project → add PostgreSQL service → set `DATABASE_URL`
2. Deploy from repo (Dockerfile + railway.json included)
3. Health check: `/api/health`

## API routes
- `GET /api/overpass?kind=buildings|roads|places|water|boundary&bbox=w,s,e,n` — Overpass proxy with cache + rate limit
- `GET /api/search?q=` — Nominatim + local districts
- `GET/POST/DELETE /api/bookmarks` — saved locations
- `GET/POST /api/preferences` — user preferences
- `GET /api/elevation?lat&lng` — DEM elevation
- `GET /api/route?from=lng,lat&to=lng,lat` — OSRM routing
- `GET /api/health` — health check
