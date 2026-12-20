# GPS API — specification for the li-dashboard frontend

> **Public repo — never commit tokens.** All tokens below are placeholders.

## 1. Overview

- **Base URL:** `https://api-li-dashboard.apps.grok.bot`
- **Purpose:** receives live GPS coordinates from Kuba's Android app ("Przekaźnik") and exposes them, together with the GPS relay configuration, to the car dashboard at `https://li.walin.ski`.

### Public endpoints (no auth)

| Method | Path | Response |
|---|---|---|
| GET | `/health` | `200 { "ok": true }` |
| GET | `/openapi.json` | OpenAPI 3.1 schema (no secrets, no location data) |

## 2. Authentication & security

- **NEVER hardcode tokens** in this repository.
- The dashboard authenticates with header `Authorization: Bearer <DASHBOARD_TOKEN>`.
- Store `<DASHBOARD_TOKEN>` **only** in browser `localStorage` under key `li_gps_token`. The user enters it once in a simple settings section/modal on the dashboard (masked input, **Zapisz / Save** and **Wyczyść / Clear** buttons).
- Missing or invalid token → `401 { "error": "unauthorized" }`. On 401 the UI should prompt for the token again.
- CORS allows origins `https://li.walin.ski`, `http://localhost:*`, `http://127.0.0.1:*`; methods `GET, POST, PUT, OPTIONS`; headers `Authorization, Content-Type`.
- Przekaźnik uses a separate token for `POST /api/location`; the dashboard never sends positions.

## 3. Dashboard endpoints

### `GET /api/location`

Headers: `Authorization: Bearer <DASHBOARD_TOKEN>`

Response `200`:

```json
{
  "location": {
    "lat": 51.8551,
    "lon": 19.4062,
    "accuracy": 8.5,
    "speed": 12.4,
    "heading": 182.0,
    "ts": 1797750000000,
    "updatedAt": "2026-12-20T06:20:00.000Z"
  },
  "config": {
    "enabled": true,
    "onlyInAndroidAuto": true,
    "intervalSec": 30,
    "updatedAt": "2026-12-20T06:15:00.000Z"
  }
}
```

Notes:
- `location` is `null` if no position has been sent yet.
- `accuracy` (meters), `speed` (m/s) and `heading` (degrees 0–360) may be `null`.
- `ts` = epoch milliseconds from the phone; `updatedAt` = server ISO-8601 UTC timestamp.
- There is intentionally **no** `inAndroidAuto` field in the location payload.

### `GET /api/config`

Headers: `Authorization: Bearer <DASHBOARD_TOKEN>`

Response `200`:

```json
{ "enabled": true, "onlyInAndroidAuto": true, "intervalSec": 30, "updatedAt": "2026-12-20T06:15:00.000Z" }
```

### `PUT /api/config`

Headers: `Authorization: Bearer <DASHBOARD_TOKEN>`, `Content-Type: application/json`

Body (partial or full):

```json
{ "enabled": true, "onlyInAndroidAuto": true, "intervalSec": 15 }
```

Validation:
- `intervalSec` — integer, 5–3600. Recommended UI presets: 5 s, 15 s, 30 s, 60 s, 300 s.
- `enabled` — boolean, master on/off for GPS sending.
- `onlyInAndroidAuto` — boolean: `true` = Przekaźnik sends GPS only while connected to Android Auto; `false` = also outside Android Auto (e.g. for testing).
- Invalid input → `400 { "error": "..." }`.

Response `200`: full updated config object including `updatedAt`.

**Propagation:** Przekaźnik receives the updated config immediately in the response to its next `POST /api/location`, and also checks `GET /api/config` when Android Auto connects and periodically in the background.

## 4. Frontend integration notes (for Codex)

```js
const API = "https://api-li-dashboard.apps.grok.bot";
const getToken = () => localStorage.getItem("li_gps_token");

async function api(path, options = {}) {
  const token = getToken();
  if (!token) throw new Error("no-token");
  const res = await fetch(API + path, {
    ...options,
    headers: {
      Authorization: "Bearer " + token,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  if (res.status === 401) throw new Error("unauthorized");
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "http-" + res.status);
  return data;
}

// Read last position + config
const { location, config } = await api("/api/location");

// Update config (partial)
const newConfig = await api("/api/config", {
  method: "PUT",
  body: JSON.stringify({ intervalSec: 15 }),
});
```

Guidelines:
- **Polling:** poll `GET /api/location` every `config.intervalSec`, clamped to 5–60 s.
- **Stale / offline:** show the age of the position (from `ts` / `updatedAt`, e.g. "2 min temu"); handle `location: null` and network errors gracefully (keep last known value, show an offline badge).
- **Touch-friendly car UI** with large tap targets:
  - Interval presets: **5 s, 15 s, 30 s, 60 s, 5 min** (5 min = 300).
  - Toggle **Wysyłanie GPS** → `enabled`.
  - Toggle **Tylko w Android Auto** → `onlyInAndroidAuto`.
  - One-time token input (**Token GPS**), masked, saved to `localStorage` key `li_gps_token`.
