variable "datadog_api_url" {
  description = "Datadog API URL for your site, e.g. https://api.datadoghq.com/, https://api.datadoghq.eu/, https://api.uk1.datadoghq.com/."
  type        = string
  default     = "https://api.datadoghq.com/"
}

variable "create_rum_application" {
  description = "Create the sandbox RUM application. Set to false and provide existing_rum_application_id to attach operations to an app you already have."
  type        = bool
  default     = true
}

variable "existing_rum_application_id" {
  description = "ID of an existing RUM application, used when create_rum_application = false."
  type        = string
  default     = ""

  validation {
    condition     = var.existing_rum_application_id == "" || can(regex("^[0-9a-f-]{36}$", var.existing_rum_application_id))
    error_message = "existing_rum_application_id must be a UUID."
  }
}

variable "rum_application_name" {
  description = "Name of the sandbox RUM application."
  type        = string
  default     = "doggo-supplies-web"
}

variable "operations_dir" {
  description = "Directory of operation definitions (one YAML or JSON file per operation, filename = operation name)."
  type        = string
  default     = "operations"
}

variable "common_tags" {
  description = "Tags added to every operation."
  type        = list(string)
  default     = ["managed_by:terraform", "repo:rum-operations-platform-datadog", "env:sandbox"]
}

variable "journey_links" {
  description = "Optional map of operation name => journey ID, to link operations to existing journeys."
  type        = map(string)
  default     = {}
}
