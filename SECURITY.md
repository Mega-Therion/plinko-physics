# Security policy

## Supported versions

Security fixes land on `master` and in the latest `0.8.x` release. Older pre-1.0 versions are not maintained.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting on this repository (Security → Report a vulnerability). Do not open a public issue with exploit details. Include the affected version, a minimal reproduction, and the impact you observed. You can expect an acknowledgement within a few days.

## Threat model

Spectral Plinko Lab has two runtimes:

1. **The hosted page** (`index.html` / `public/index.html`) is a standalone, client-side demonstration. It has no server component, no accounts, and no network writes beyond loading its own assets and the optional Google Fonts stylesheet.
2. **The local companion** (`bridge.mjs`) is a loopback-only coordination service for a browser tab and local MCP agents. It is not designed to be internet-facing.

The companion's boundary:

- It binds `127.0.0.1` only. Never reverse-proxy it or expose it to a LAN or the internet.
- Agent routes require a 256-bit bearer token generated on first run and stored with mode `0600` under the user's config directory.
- Browser routes require a same-origin `Host`/`Origin` (or `Sec-Fetch-Site: same-origin`) request.
- There is no CORS allowance, no redirect following in the MCP client, and no remote URL support: the MCP client refuses a `SPECTRAL_PLINKO_URL` that is not `127.0.0.1`, `::1`, or `localhost`.
- Agent names are self-declared display labels, not authenticated identities. Every holder of the local token has the same command permissions.

Data handling:

- The append-only event ledger and the token live outside the source tree, in the user's XDG config/data directories.
- The ledger retains the most recent 5000 events and is compacted atomically at boot and at runtime.
- Request bodies are capped at 32 KiB; the command queue is capped at 80 entries; command history at 300.

## Hardening in 0.8.0

- Restrictive CSP plus `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, COOP/CORP, and a minimal Permissions-Policy.
- Static responses revalidate with an `ETag` instead of being cached stale for an hour.
- Path traversal, NUL bytes, malformed escapes, and directory requests are refused without leaking filesystem details.
- Wrong methods answer `405` with `Allow`; internal errors answer a generic `500` and are logged server-side.
- Graceful shutdown, startup port errors, and unhandled-error logging.

## Known limitations

- The single-file page uses one inline application script, so its CSP must allow `script-src 'unsafe-inline'`. There is no user-generated HTML sink: chat and disk labels are written with `textContent`, and the few template-based renderers escape their inputs.
- Google Fonts is an optional cosmetic CDN with system-font fallbacks; the page works without it.
- Multi-agent coordination is local and cooperative. It is not a security boundary between agents that share the same machine account.
