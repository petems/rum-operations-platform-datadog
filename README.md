# RUM Operations, platform-side

A sandbox showing **Datadog RUM Operations defined entirely on the platform side**. Every operation lives in Terraform (or the API or MCP). None of them are in the application's code.

The app is **Doggo Supplies**, a small, dependency-free ecommerce shop. It loads the Browser RUM SDK with default auto-instrumentation and nothing more. It never calls `startOperation`, `succeedOperation` or `failOperation`. Operations are built from the views, actions, resources and errors the SDK already collects.

```
.
├── app/                       Dummy shop (Node, zero deps) + vanilla RUM SDK
├── terraform/
│   ├── main.tf                RUM application + operations module
│   ├── operations/*.yaml      ONE FILE PER OPERATION  ← app teams PR here
│   ├── modules/rum-operations datadog_rum_operation + journey links
│   └── imports.tf.example     Adopting UI/MCP/API-created operations
├── scripts/rum-ops.sh         RUM Operations REST API helper (list/get/export/create/delete)
├── examples/api/              Raw API payload (for a drift demo)
├── traffic/                   Playwright sessions that walk the shop's journeys
├── docs/                      MCP, Bits AI, verified provider facts
└── .github/workflows/         PR plan / master apply
```

## Two ways to define an operation

| | SDK-instrumented | **Platform-side (this repo)** |
|---|---|---|
| Where it's defined | Frontend code (`DD_RUM.startOperation(...)`) | Datadog config: UI, API, MCP, **Terraform** |
| Change requires | App release | PR to this repo, then `terraform apply` |
| Built from | Explicit SDK calls | Existing RUM events matched by search queries |
| Editable in Datadog | Description only | Everything |
| Limit | None | 1,000 per RUM application |
| Manageable by Terraform/API/MCP | No | Yes |

## Quick start

Prerequisites: Terraform ≥ 1.6, Node ≥ 22, and an API key plus application key. The application key needs **RUM Apps Write**. RUM without Limits must be enabled for operations.

Keys are read from [envchain](https://github.com/sorah/envchain), so they never touch disk or shell history. The `datadog` namespace holds `DD_API_KEY` and `DD_APP_KEY`:

```bash
envchain --set datadog DD_API_KEY DD_APP_KEY   # one-off
# Non-US1 site? Also: export DD_SITE=datadoghq.eu TF_VAR_datadog_api_url=https://api.datadoghq.eu/

make init
envchain datadog make plan apply   # creates the RUM app + 4 operations
make app-env                       # writes app/.env (app ID + client token from TF outputs)
make app                           # http://localhost:3000
envchain datadog make ops-list     # confirm via the API

# In another terminal, generate data:
make traffic-install
SESSIONS=50 make traffic
```

Then open **Digital Experience → Operations** in Datadog. Metrics can take up to 15 minutes to appear after an operation is created.

To attach the operations to an app you already have, set `create_rum_application = false` and `existing_rum_application_id` in `terraform/terraform.tfvars`.

## The operations

Every query matches events the SDK collects with no custom code. Click names come from `data-dd-action-name` attributes in the HTML. **The SDK records these as `click on <name>`**, so `data-dd-action-name="pay"` is matched with `@action.name:"click on pay"`. Always check the recorded name in the RUM Explorer before you write a query.

| Operation | Start | Stop (success) | Error | Abandoned |
|---|---|---|---|---|
| `checkout` | view `/checkout` | view `/order/confirmation` | `pay` click **then** a `*declined*` console error within 60 s (`in_order` composite) | `back_to_cart` click |
| `add_to_cart` | `add_to_cart` click | `POST /api/cart` 200 | `POST /api/cart` 5xx | |
| `product_search` | `search_submit` click | `/api/search` 200 | `/api/search` 5xx | |
| `login` | `login_submit` click | view `/account` | `/api/login` 401 | |

The app injects failure through environment variables (`PAYMENT_DECLINE_RATE`, `SEARCH_ERROR_RATE`, `CART_ERROR_RATE` and the latency knobs; see `app/.env.example`). A card ending in `0002` always declines, and the password is `woof`.

## Adding an operation (the PR workflow)

1. Add `terraform/operations/<name>.yaml`. The filename becomes the operation `name`: lowercase, no spaces. Changing the name **recreates** the operation.

   ```yaml
   display_name: Wishlist add
   description: Clicking the heart until the wishlist API confirms.
   tags: [team:catalogue]
   steps:
     - type: start          # start | update | stop | error | abandoned
       nodes:
         - query: '@type:action @action.name:"click on wishlist_add"'
     - type: stop
       nodes:
         - query: "@type:resource @resource.url_path:/api/wishlist @resource.status_code:200"
   ```

   A step sets exactly one of `nodes` (any query matches) or `composite` (`kind: all_of | in_order`, 2–16 `predicates`, optional `max_window_ms` up to 1,800,000). The module checks this at plan time.
2. Open a PR. CI runs `fmt`, `validate` and `plan`, and posts the plan as a comment. `CODEOWNERS` routes review to the platform team.
3. Merge to `master` and CI applies. Plan and apply are opt-in: configure a remote state backend, add the `DD_API_KEY` and `DD_APP_KEY` secrets, then set the repo variable `ENABLE_DATADOG_CI=true`. Until then, CI only runs `fmt` and `validate`. Every operation gets the tags `managed_by:terraform`, `repo:...` and `env:sandbox`.

Prototype step queries in the RUM Explorer first: if a query returns the events you expect there, it will drive the operation.

## Adopting operations created in the UI, MCP or API

Anything created outside Terraform is drift. To bring an operation under management:

```bash
./scripts/rum-ops.sh list
./scripts/rum-ops.sh export wishlist_add > terraform/operations/wishlist_add.json   # prints an import block on stderr
cp terraform/imports.tf.example terraform/imports.tf                              # paste the block in
make plan apply                                                                   # then delete imports.tf
```

To try the drift scenario, run `./scripts/rum-ops.sh create examples/api/create-wishlist.json` after you set its `application_id`.

## Side effects to know about

- **Auto-created SLOs.** If automatic SLO creation is on for the org, creating an operation also creates an availability SLO tagged `feature_operation:<name>`. Deleting the operation deletes that SLO. **Renaming the operation, or changing its `application_id`, leaves the old SLO behind**, so clean it up yourself.
- **`application_id` changes update the operation in place.** The provider has no `RequiresReplace` on `application_id`, so moving operations to a different RUM application is a one-variable change. Because of the orphaned-SLO behaviour above, SLO history still starts over against the new app.
- **One app per operation.** An operation cannot span several RUM applications.
- **Rate limits.** Heavy Terraform use of RUM configuration endpoints can hit 429s. Use `-parallelism` if you scale this up.

## API, MCP and Bits AI

- **REST API**: `/api/v2/rum/operations` supports full CRUD, `by-name`, `search` and journey `strong_links`. See `scripts/rum-ops.sh`.
- **MCP Server**: the `rum` toolset has `create_`, `update_`, `delete_`, `search_rum_operations`, `get_rum_operation_summary` and `get_rum_operation_insights`. It suits prototyping and investigation. It is not a substitute for IaC. See [docs/mcp.md](docs/mcp.md).
- **Bits AI** can investigate an operation ("Investigate with Bits" or the recommendation cards). It does not create or configure operations.

See [docs/verified-facts.md](docs/verified-facts.md) for what was checked against the provider and client source, and the open questions.
