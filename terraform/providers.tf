# Credentials come from DD_API_KEY and DD_APP_KEY in the environment.
# The application key needs RUM Apps Write (rum_apps_write) to manage operations.
provider "datadog" {
  api_url = var.datadog_api_url
}
