# Third-Party License Inventory

Read-only inventory of third-party packages and vendored runtime assets used by
`plinko-physics`. Repository license selection remains a reserved owner decision
and is not modified here.

## Runtime dependencies (`package.json` / `public/vendor/`)

| Package / Asset | Version | License | Notes |
| --- | --- | --- | --- |
| `matter-js` (`vendor/matter.min.js`, `public/vendor/matter.min.js`) | `0.20.0` | MIT | Self-hosted physics build; upstream license mirrored at `vendor/matter-js.LICENSE.txt` and `public/vendor/matter-js.LICENSE.txt`. |
| `mathjs` | `^14.9.1` | Apache-2.0 | Served locally from `/vendor/math.js` by `bridge.mjs`. |
| `@modelcontextprotocol/server` | `2.5.0` | MIT | Local MCP companion server. |
| `zod` | `^4.1.12` | MIT | Schema validation for MCP tool inputs. |

## Development dependencies

| Package | Version | License |
| --- | --- | --- |
| `eslint` | `^10.17.0` | MIT |
| `@eslint/js` | `^10.0.1` | MIT |
| `globals` | `^17.15.0` | MIT |

## HERO04 showcase assets

- **Zero new external assets or fonts introduced.**
- The geometric fallback seal placeholder in `public/space-hero-physics.mjs` and `public/chat-matrix.html` is pure inline SVG geometry with zero external URLs.
