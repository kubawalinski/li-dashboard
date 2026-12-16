# Project Agent Rules

## Browser Testing Workflow

Whenever the user asks to test, preview, or open the dashboard in the browser:

1. **Do NOT start a local HTTP server** (`localhost` / `127.0.0.1`) for browser testing unless the user explicitly asks for local hosting.
2. Run local verification first (`node --check` on JS files and `node --test tests/*.test.cjs`).
3. Commit and push the changes to GitHub so GitHub Pages publishes them.
4. Once deployed, open the live HTTPS address specified in `CNAME` (e.g. `https://li.walin.ski`) in the browser pane.

## Privacy

- Never commit personal coordinates, addresses, or home town names into the repository. User location coordinates must remain strictly client-side in browser `localStorage`.
