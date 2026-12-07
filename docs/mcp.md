# Prototyping operations with the Datadog MCP Server

Use MCP to **explore and prototype** operations, and Terraform to **own** them. MCP calls are imperative: there is no state, no plan or diff, and no review gate. Anything you create through MCP is drift until you adopt it (see README, "Adopting operations").

## Connect (Claude Code)

The `rum` toolset is not on by default (only `core` is), so request it in the URL:

```bash
# US1. For other sites, prefix the site with "mcp.": mcp.datadoghq.eu, mcp.uk1.datadoghq.com, mcp.us5.datadoghq.com, ...
claude mcp add --transport http datadog-mcp "https://mcp.datadoghq.com/v1/mcp?toolsets=core,rum"
```

OAuth is the recommended authentication method. The user needs `mcp_read` or `mcp_write`, plus RUM Apps Read or Write for the operations tools. The US government sites are not supported. See the [setup docs](https://docs.datadoghq.com/mcp_server/setup/).

## Operations tools in the `rum` toolset

| Tool | Notes |
|---|---|
| `search_rum_operations` | List or search operations |
| `get_rum_operation_summary` / `get_rum_operation_insights` | Health and insights for one operation |
| `create_rum_operation` | Platform-side only. Cannot create SDK-instrumented operations |
| `update_rum_operation` | Cannot rename. A rename means delete and recreate |
| `delete_rum_operation` | Leaves related SLOs and monitors in place |

## Prompts to try against this sandbox

- "List the RUM operations on the `doggo-supplies-web` application and show their success rate over the last 4 hours."
- "Why is the `checkout` operation failing? Break the failures down by error message."
- "Draft step queries for a 'wishlist add' operation: start on the `wishlist_add` click, stop on a 200 from `/api/wishlist`. Validate the queries against the last hour of RUM events, but **don't create it**. Give me the YAML for `terraform/operations/`."

The last prompt shows the intended loop: MCP finds and validates the queries, and the result lands in a PR.
