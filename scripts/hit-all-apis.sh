#!/usr/bin/env bash
set -euo pipefail

# Hits all CHA-BAGAN OPS AI HTTP endpoints against the running server and prints live status + latency.
BASE_URL="${API_BASE_URL:-http://localhost:4001}"
export NO_PROXY="${NO_PROXY:-localhost,127.0.0.1}"

PASS=0
FAIL=0

hit() {
  local method="$1"
  local path="$2"
  local expected_csv="$3"
  local role="${4:-sre-on-call}"
  local body="${5:-}"
  local out_file="/tmp/chabagan_api_resp.json"
  local curl_args=(-sS -o "$out_file" -w "%{http_code} %{time_total}" -X "$method" -H "X-Actor-Role: $role" -H "Content-Type: application/json")
  if [ -n "$body" ]; then
    curl_args+=(-d "$body")
  fi

  local result
  result=$(curl "${curl_args[@]}" "${BASE_URL}${path}" || echo "000 0")
  local code="${result%% *}"
  local secs="${result##* }"
  local ms
  ms=$(awk -v s="$secs" 'BEGIN { printf "%.1f", s * 1000 }')

  if [[ ",${expected_csv}," == *",${code},"* ]]; then
    PASS=$((PASS + 1))
    printf "  PASS  %-6s %-42s HTTP %s (%sms)\n" "$method" "$path" "$code" "$ms"
  else
    FAIL=$((FAIL + 1))
    printf "  FAIL  %-6s %-42s HTTP %s (expected %s) (%sms)\n" "$method" "$path" "$code" "$expected_csv" "$ms"
  fi
}

echo "[api-smoke] Hitting all endpoints on ${BASE_URL}"

# 1. Health, Metrics & Docs
hit GET /healthz 200
hit GET /readyz 200
hit GET /metrics 200
hit GET /openapi.json 200
hit GET /docs 200

# 2. Config, SLO & Telemetry
hit GET /config/platform 200
hit GET /services 200
hit GET /slo 200
hit GET /slo/counters 200
hit GET /slo/export 200
hit GET /observations 200
hit GET /revisions 200
hit GET /calibration 200
hit GET /config/llm 200
hit GET /config/github 200
hit GET /adapter-switch 200
hit GET /scenarios 200

# 3. Create live emulated incident and exercise full lifecycle endpoints
hit POST /emulate 201 sre-on-call '{"serviceId":"edge-gateway","errorRatePct":12.5,"latencyP99Ms":890,"changeObject":"edge-gateway","changeField":"spec.replicas"}'
read -r INC_ID SCENARIO_ID PLAN_ID ACT_ID ACT_NAME ACT_TARGET REQ_APP < <(bun -e '
  const d = JSON.parse(await Bun.file("/tmp/chabagan_api_resp.json").text());
  const inc = d.incidents?.[0] ?? {};
  const act = inc.plan?.actions?.[0] ?? {};
  console.log([inc.id ?? "", inc.scenarioId ?? "", inc.plan?.id ?? "", act.id ?? "", act.action ?? "", act.target ?? "", Boolean(act.requiresApproval)].join(" "));
')

if [ -n "$INC_ID" ]; then
  hit GET /incidents 200
  hit GET "/incidents/${INC_ID}" 200
  hit GET "/history/${INC_ID}" 200
  hit POST "/incidents/${INC_ID}/agent/run" 200 sre-on-call
  hit GET "/incidents/${INC_ID}/agent/trajectory" 200
  hit POST "/incidents/${INC_ID}/agent/autonomy" 200 sre-on-call '{"level":"L2","actor":"api-smoke"}'

  if [ -n "$PLAN_ID" ] && [ -n "$ACT_ID" ]; then
    if [ "$REQ_APP" = "true" ]; then
      hit POST "/incidents/${INC_ID}/approvals" 200 platform-engineer "{\"plan_id\":\"${PLAN_ID}\",\"action_id\":\"${ACT_ID}\",\"decision\":\"approve\",\"actor\":\"api-smoke\"}"
    fi
    hit POST "/incidents/${INC_ID}/actions" "200,202,409" sre-on-call "{\"plan_id\":\"${PLAN_ID}\",\"action_id\":\"${ACT_ID}\",\"action\":\"${ACT_NAME}\",\"target\":\"${ACT_TARGET}\",\"idempotency_key\":\"smoke-${INC_ID}\",\"actor\":\"api-smoke\"}"
  fi

  hit POST "/incidents/${INC_ID}/verification" 200 sre-on-call '{"actor":"api-smoke","cause_removed":true,"symptom_resolved":true,"hold_period_seconds":600,"note":"API smoke verification"}'
  hit POST "/incidents/${INC_ID}/closure" 200 sre-on-call '{"actor":"api-smoke","recovery_summary":"API smoke closure"}'
  hit GET "/incidents/${INC_ID}/pir" 200
  hit GET "/slo/counters?scenario=${SCENARIO_ID}&service=edge-gateway" 200
else
  FAIL=$((FAIL + 1))
  echo "  FAIL  Could not extract INC_ID from POST /emulate"
fi

# 4. Alerts, Notifications, Logs & Workers
hit GET /alerts 200
hit GET /notifications 200
hit POST /notifications/read-all 200
hit GET /logs 200
hit GET /workers/status 200
hit POST /workers/tick 200 platform-engineer

echo "[api-smoke] Summary: ${PASS} passed, ${FAIL} failed."
[ "$FAIL" -eq 0 ]
