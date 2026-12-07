SHELL := /bin/bash
TF := OTEL_TRACES_EXPORTER= terraform -chdir=terraform

.PHONY: help init fmt validate plan apply destroy app-env app traffic-install traffic ops-list

help: ## Show targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  %-16s %s\n", $$1, $$2}'

init: ## terraform init
	$(TF) init

fmt: ## terraform fmt (recursive)
	$(TF) fmt -recursive

validate: ## terraform validate
	$(TF) validate

plan: ## terraform plan
	$(TF) plan -out=tfplan

apply: ## terraform apply the saved plan
	$(TF) apply tfplan

destroy: ## Tear down the RUM app and operations
	$(TF) destroy

app-env: ## Write app/.env from terraform outputs
	@{ \
	  echo "DD_APPLICATION_ID=$$($(TF) output -raw rum_application_id)"; \
	  echo "DD_CLIENT_TOKEN=$$($(TF) output -raw rum_client_token)"; \
	  echo "DD_SITE=$${DD_SITE:-datadoghq.com}"; \
	  grep -vE '^(DD_APPLICATION_ID|DD_CLIENT_TOKEN|DD_SITE)=' app/.env.example | grep -v '^#' | grep -v '^$$'; \
	} > app/.env
	@echo "wrote app/.env"

app: ## Run the shop on http://localhost:3000
	cd app && npm start

traffic-install: ## Install Playwright + Chromium for the traffic generator
	cd traffic && npm install && npx playwright install chromium

traffic: ## Generate SESSIONS (default 10) browser sessions against the running app
	cd traffic && SESSIONS=$${SESSIONS:-10} node journeys.mjs

ops-list: ## List RUM operations via the API
	./scripts/rum-ops.sh list
