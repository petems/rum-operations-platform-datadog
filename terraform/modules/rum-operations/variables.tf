variable "application_id" {
  description = "RUM application every operation in this module belongs to. Keep it a variable: moving operations to another app is a one-line change."
  type        = string
}

variable "common_tags" {
  description = "Tags merged into every operation's tags."
  type        = list(string)
  default     = []
}

variable "journey_links" {
  description = "Map of operation name => journey ID."
  type        = map(string)
  default     = {}
}

variable "operations" {
  description = "Map of operation name => definition. Mirrors the datadog_rum_operation schema."
  type = map(object({
    display_name = optional(string)
    description  = optional(string)
    category     = optional(string)
    tags         = optional(list(string), [])
    steps = list(object({
      type = string # start | update | stop | error | abandoned
      nodes = optional(list(object({
        query = string
      })))
      composite = optional(object({
        kind          = string # all_of | in_order
        max_window_ms = optional(number)
        predicates = list(object({
          query = string
        }))
      }))
    }))
  }))

  validation {
    condition     = alltrue([for name, _ in var.operations : can(regex("^[a-z0-9_.-]+$", name))])
    error_message = "Operation names (file names) must be lowercase with no spaces: letters, digits, '_', '-', '.'."
  }

  validation {
    condition = alltrue(flatten([
      for _, op in var.operations : [
        for s in op.steps : contains(["start", "update", "stop", "error", "abandoned"], s.type)
      ]
    ]))
    error_message = "Every step type must be one of start, update, stop, error, abandoned."
  }

  validation {
    condition = alltrue(flatten([
      for _, op in var.operations : [
        for s in op.steps : (s.nodes == null) != (s.composite == null)
      ]
    ]))
    error_message = "Each step must set exactly one of `nodes` or `composite`."
  }

  validation {
    condition     = alltrue([for _, op in var.operations : anytrue([for s in op.steps : s.type == "start"])])
    error_message = "Every operation needs at least one `start` step."
  }
}
