terraform {
  required_version = ">= 1.6"

  required_providers {
    datadog = {
      source = "DataDog/datadog"
      # datadog_rum_operation and datadog_rum_operation_journey_link arrived in v4.27.0.
      version = ">= 4.32.0, < 5.0.0"
    }
  }
}
