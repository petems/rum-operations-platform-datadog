output "rum_application_id" {
  description = "RUM application ID (DD_APPLICATION_ID for the app)."
  value       = local.application_id
}

output "rum_client_token" {
  description = "RUM client token (DD_CLIENT_TOKEN for the app). Empty when using an existing application."
  value       = var.create_rum_application ? datadog_rum_application.shop[0].client_token : ""
  sensitive   = true
}

output "operation_ids" {
  description = "Map of operation name => Datadog operation ID."
  value       = module.rum_operations.operation_ids
}
