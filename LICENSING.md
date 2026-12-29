# Licensing

Tallyline is dual-tier: the self-hosted app is copyleft, and the pieces you embed in other tools are permissive.

| Path | License | Package |
|------|---------|---------|
| Everything not listed below (including `apps/api`, `apps/web`, `packages/*` bar the one below, `tools/e2e`, `ops/`, `docs/`) | [AGPL-3.0-only](./LICENSE) | private workspace packages |
| `apps/mcp-server/` | [MIT](./apps/mcp-server/LICENSE) | `@duketopceo/tallyline-mcp-server` |
| `packages/intake-client/` | [MIT](./packages/intake-client/LICENSE) | `@tallyline/intake-client` |
| `tools/cli/` | [MIT](./tools/cli/LICENSE) | `@duketopceo/tallyline-cli` |
| `tools/design-audit/` | [MIT](./tools/design-audit/LICENSE) | `@tallyline/design-audit` (private; reads app source as text) |
| `integrations/n8n/` | [MIT](./integrations/n8n/LICENSE) | `n8n-nodes-tallyline` |
| `integrations/composio/` | [MIT](./integrations/composio/LICENSE) | `@tallyline/composio` |
| `plugins/tallyline/` | [MIT](./plugins/tallyline/LICENSE) | Agent plugin (Claude Code, Codex, Devin, Cursor, Factory) and session hooks |
| `gemini-extension.json`, `.agents/plugins/marketplace.json` | MIT | Plugin pointers at the repo root; they hold no code |

**AGPL-3.0 in short:** free to use and modify, including privately. If you host or distribute a modified version, you must publish your source under the same license.

**Earlier releases:** v1.0.0 and all commits before the AGPL-3.0 change were published under the MIT License and remain available under MIT.

**Contributions** are accepted under the license of the path they change.
