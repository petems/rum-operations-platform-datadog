# ---------------------------------------------------------------------------
# RUM application the dummy shop reports into
# ---------------------------------------------------------------------------
resource "datadog_rum_application" "shop" {
  count = var.create_rum_application ? 1 : 0

  name                       = var.rum_application_name
  type                       = "browser"
  rum_event_processing_state = "ALL"
}

locals {
  application_id = var.create_rum_application ? datadog_rum_application.shop[0].id : var.existing_rum_application_id

  # Each file in operations/ is one operation; the filename (minus extension) is its name.
  # yamldecode also parses JSON, so `scripts/rum-ops.sh export` output can be dropped in as-is.
  operation_files = setunion(
    fileset("${path.module}/${var.operations_dir}", "*.yaml"),
    fileset("${path.module}/${var.operations_dir}", "*.yml"),
    fileset("${path.module}/${var.operations_dir}", "*.json"),
  )

  operations = {
    for f in local.operation_files :
    trimsuffix(trimsuffix(trimsuffix(f, ".yaml"), ".yml"), ".json") =>
    yamldecode(file("${path.module}/${var.operations_dir}/${f}"))
  }
}

# ---------------------------------------------------------------------------
# RUM Operations: defined here, not in the app's code
# ---------------------------------------------------------------------------
module "rum_operations" {
  source = "./modules/rum-operations"

  application_id = local.application_id
  operations     = local.operations
  common_tags    = var.common_tags
  journey_links  = var.journey_links
}
