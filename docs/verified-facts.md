# Verified facts and open questions

Checked on 7 December 2026 against the source on GitHub `master` and the published docs.

## Verified

| Behaviour | Source | Result |
|---|---|---|
| `datadog_rum_operation` and `datadog_rum_operation_journey_link` exist | provider `docs/resources/rum_operation*.md` | ✅ Added in v4.27.0. The latest is v4.32.0 (25 November 2026) |
| Schema: `name`, `application_id` and `steps` required; `display_name`, `description`, `category` and `tags` optional | provider resource source | ✅ |
| Step `type` values | provider (enum from the Go client) | `start`, `update`, `stop`, `error`, `abandoned` |
| `nodes` and `composite` are mutually exclusive | provider `ExactlyOneOf` | ✅ |
| Composite: `kind` is `all_of` or `in_order`; 2–16 predicates; `max_window_ms` 0–1,800,000 | provider validators | ✅ |
| Changing `name` forces replacement | `RequiresReplace` on `name` | ✅ |
| Changing `application_id` | provider source | In-place update, not a replacement. The old SLO is left behind |
| Auto-SLO tag and lifecycle | resource description | Tagged `feature_operation:<name>`. Deleted with the operation. Orphaned when the operation is renamed or its app changes |
| `application_id` must be a UUID | provider source | ✅ |
| Import IDs | provider docs | Operation `<operation_id>`; journey link `<operation_id>:<journey_id>` |
| API clients' "unstable" flag | Python `configuration.py`, Go `configuration.go`, provider `api_instances_helper.go` on `master` | Not required on `master`: there are no RUM operation entries in the unstable-operations lists. Older client versions required it |
| API endpoints and authentication | Python client `rum_operations_api.py` | `/api/v2/rum/operations` (POST), `/{id}` (GET, PUT, DELETE), `/by-name/{name}`, `/search`, `/strong_links` (GET, POST), `/strong_links/{id}/{feature_id}` (PUT, DELETE). Accepts an API key plus an application key, or a bearer token |
| MCP endpoint and toolset syntax | docs.datadoghq.com/mcp_server/setup | `https://mcp.<site>/v1/mcp?toolsets=rum` |

## Observed in a live sandbox (US1, 7 December 2026)

- `terraform apply` created the app and all four operations. A second plan showed **no changes**, so the provider reads back exactly what it writes.
- Changing step queries is an **in-place update** (`0 to add, 4 to change`). Operation IDs and SLOs were kept.
- Automatic SLO creation was on in the org: an SLO called "Availability SLO for checkout operation", tagged `feature_operation:checkout`, appeared at creation.
- `data-dd-action-name="pay"` is recorded by Browser SDK v6 as `@action.name:"click on pay"`. Queries must use the recorded value.
- The API `GET /by-name/{name}` response includes server-side `id`, `composite_rule_id` and `config_version` fields. `scripts/rum-ops.sh export` strips them, and its output matches the YAML exactly.

## Still open

- **GA or Preview?** The clients no longer flag these endpoints as unstable, which points to GA. Check the banner on the API reference page for the current status.
- **`category` values.** The provider accepts any string and the provider example uses `form_submission`. Whether the UI recognises a fixed set of categories has not been checked.
- **Query semantics** of `abandoned` steps, and how `update` steps affect duration. Test these in the sandbox.
- **Rename behaviour in the UI** for Terraform-managed operations.
