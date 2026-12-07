resource "datadog_rum_operation" "this" {
  for_each = var.operations

  name           = each.key
  display_name   = each.value.display_name
  description    = each.value.description
  category       = each.value.category
  application_id = var.application_id
  tags           = toset(concat(var.common_tags, each.value.tags))
  steps          = each.value.steps
}

resource "datadog_rum_operation_journey_link" "this" {
  for_each = var.journey_links

  operation_id = datadog_rum_operation.this[each.key].id
  journey_id   = each.value
}
