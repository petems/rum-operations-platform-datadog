#!/usr/bin/env bash
# Thin wrapper over the public RUM Operations API (/api/v2/rum/operations).
# Useful for inspecting what Terraform (or the UI / MCP) created, and for exporting
# UI-created operations into terraform/operations/ so they can be imported.
#
# Needs: curl, jq, DD_API_KEY, DD_APP_KEY. Optional: DD_SITE (default datadoghq.com).
set -euo pipefail

: "${DD_API_KEY:?set DD_API_KEY}"
: "${DD_APP_KEY:?set DD_APP_KEY}"
API="https://api.${DD_SITE:-datadoghq.com}/api/v2/rum/operations"

call() {
  local method=$1 url=$2
  shift 2
  curl -sS --fail-with-body -X "$method" "$url" \
    -H "DD-API-KEY: ${DD_API_KEY}" \
    -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
    -H "Content-Type: application/json" "$@"
}

usage() {
  cat <<USAGE
Usage: $0 <command> [args]

  list                    Search operations (name, id, application, tags)
  get <id>                Get one operation by ID (raw JSON)
  get-by-name <name>      Get one operation by name (raw JSON)
  export <name>           Print the operation in terraform/operations/ format (JSON)
                          plus the matching import block on stderr
  create <file.json>      POST a raw API payload (see examples/api/create-wishlist.json)
  delete <id>             Delete an operation (its auto-created SLO is removed too)
  links                   List operation <-> journey links
USAGE
}

cmd=${1:-}
case "$cmd" in
  list)
    call GET "$API/search" | jq -r '
      ["NAME","ID","APPLICATION","TAGS"],
      (.data[] | [.attributes.name, .id, (.attributes.application_id // "-"), ((.attributes.tags // []) | join(","))])
      | @tsv' | column -t -s $'\t'
    ;;
  get)
    call GET "$API/${2:?operation id}" | jq .
    ;;
  get-by-name)
    call GET "$API/by-name/${2:?operation name}" | jq .
    ;;
  export)
    name=${2:?operation name}
    resp=$(call GET "$API/by-name/$name")
    id=$(jq -r '.data.id' <<<"$resp")
    jq '.data.attributes
      | {
          display_name, description, category,
          tags: ((.tags // []) | map(select(startswith("managed_by:") or startswith("repo:") or startswith("env:") | not))),
          steps: [ .journey_rum.rum_steps[]
                   # keep only user-authored fields (drop server-side ids/versions)
                   | {
                       type,
                       nodes: (if .nodes then (.nodes | map({query})) else null end),
                       composite: (if .composite then
                                     (.composite | {kind, max_window_ms, predicates: (.predicates | map({query}))}
                                      | with_entries(select(.value != null)))
                                   else null end)
                     }
                   | with_entries(select(.value != null and .value != [])) ]
        }
      | with_entries(select(.value != null and .value != ""))' <<<"$resp"
    printf '\n# Add to terraform/imports.tf:\nimport {\n  to = module.rum_operations.datadog_rum_operation.this["%s"]\n  id = "%s"\n}\n' "$name" "$id" >&2
    ;;
  create)
    call POST "$API" --data @"${2:?payload file}" | jq .
    ;;
  delete)
    call DELETE "$API/${2:?operation id}"
    echo "deleted ${2}"
    ;;
  links)
    call GET "$API/strong_links" | jq .
    ;;
  *)
    usage
    [[ -z "$cmd" || "$cmd" == "-h" || "$cmd" == "--help" ]] || exit 1
    ;;
esac
