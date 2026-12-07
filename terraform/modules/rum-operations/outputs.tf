output "operation_ids" {
  description = "Map of operation name => Datadog operation ID."
  value       = { for name, op in datadog_rum_operation.this : name => op.id }
}
