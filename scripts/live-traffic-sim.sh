#!/usr/bin/env bash
set -euo pipefail

# Randomized live telemetry & incident generator for CHA-BAGAN OPS AI.
# Usage:
#   ./scripts/live-traffic-sim.sh                 # continuous loop (every 4s)
#   ./scripts/live-traffic-sim.sh --once          # single randomized burst
#   API_BASE_URL=http://localhost:4001 INTERVAL_SEC=3 ./scripts/live-traffic-sim.sh

BASE_URL="${API_BASE_URL:-http://localhost:4001}"
INTERVAL_SEC="${INTERVAL_SEC:-4}"
ONCE=false

for arg in "$@"; do
  case "$arg" in
    --once) ONCE=true ;;
  esac
done

export NO_PROXY="${NO_PROXY:-localhost,127.0.0.1}"

# Fetch configured services dynamically from the backend (no hardcoded IDs)
SERVICES_JSON=$(curl -fsS "${BASE_URL}/services")
SERVICES=()
while IFS= read -r line; do
  [ -n "$line" ] && SERVICES+=("$line")
done < <(printf '%s' "$SERVICES_JSON" | bun -e 'const d = JSON.parse(await Bun.stdin.text()); for (const s of d.services ?? []) console.log(s.id);')

if [ "${#SERVICES[@]}" -eq 0 ]; then
  echo "[live-sim] No services returned from ${BASE_URL}/services" >&2
  exit 1
fi

CHANGE_FIELDS=(
  "spec.connectionPool.maxConnections"
  "spec.trafficPolicy.canaryWeight"
  "spec.retries.attempts"
  "spec.replicas"
  "spec.circuitBreaker.consecutive5xxErrors"
  "spec.timeout"
)

FAULT_MESSAGES=(
  "Upstream connection pool saturation detected on ingress"
  "Elevated 503/504 tail latency spike across destination pods"
  "Retry amplification storm triggered by transient timeout"
  "Mesh local rate-limit threshold breached during traffic surge"
  "Canary rollout regression observed on edge route"
)

rand_range() {
  local min=$1
  local max=$2
  echo $(( min + (RANDOM % (max - min + 1)) ))
}

emit_random_event() {
  local svc="${SERVICES[$((RANDOM % ${#SERVICES[@]}))]}"
  local field="${CHANGE_FIELDS[$((RANDOM % ${#CHANGE_FIELDS[@]}))]}"
  local msg="${FAULT_MESSAGES[$((RANDOM % ${#FAULT_MESSAGES[@]}))]}"
  local err_int
  local err_dec
  err_int=$(rand_range 2 22)
  err_dec=$(rand_range 0 9)
  local err_pct="${err_int}.${err_dec}"
  local p99_ms
  p99_ms=$(rand_range 280 1850)
  local canary
  canary=$(rand_range 0 25)
  local ratelimit
  ratelimit=$(rand_range 0 20)
  local retries
  retries=$(rand_range 5 45)
  local ts
  ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

  local emu_res
  emu_res=$(curl -fsS -X POST "${BASE_URL}/emulate" \
    -H "Content-Type: application/json" \
    -d "{\"serviceId\":\"${svc}\",\"errorRatePct\":${err_pct},\"latencyP99Ms\":${p99_ms},\"canaryRequests\":${canary},\"rateLimitedRequests\":${ratelimit},\"retryRequests\":${retries},\"changeObject\":\"${svc}\",\"changeField\":\"${field}\",\"summary\":\"${msg}\"}")

  local inc_id scenario_id
  read -r inc_id scenario_id < <(printf '%s' "$emu_res" | bun -e '
    const d = JSON.parse(await Bun.stdin.text());
    const inc = d.incidents?.[0];
    console.log((inc?.id ?? "") + " " + (inc?.scenarioId ?? ""));
  ')

  if [ -z "$inc_id" ]; then
    echo "${ts} [WARN] svc=${svc} emulate returned empty incident"
    return
  fi

  # Run bounded agent analysis and check Rust-accelerated counters + logs
  curl -fsS -X POST "${BASE_URL}/incidents/${inc_id}/agent/run" \
    -H "X-Actor-Role: sre-on-call" >/dev/null || true

  local ctr_json logs_json engine log_total
  ctr_json=$(curl -fsS "${BASE_URL}/slo/counters?scenario=${scenario_id}&service=${svc}")
  logs_json=$(curl -fsS "${BASE_URL}/logs?incidentId=${inc_id}")
  engine=$(printf '%s' "$ctr_json" | bun -e 'const d = JSON.parse(await Bun.stdin.text()); console.log(d.nativeMetrics?.engine ?? "ts");')
  log_total=$(printf '%s' "$logs_json" | bun -e 'const d = JSON.parse(await Bun.stdin.text()); console.log(d.total ?? 0);')

  # Randomly auto-resolve ~50% of incidents so the dashboard shows a realistic mix of active & resolved
  local status_tag="ACTIVE"
  if [ $((RANDOM % 2)) -eq 0 ]; then
    curl -fsS -X POST "${BASE_URL}/incidents/${inc_id}/verification" \
      -H "Content-Type: application/json" \
      -H "X-Actor-Role: sre-on-call" \
      -d "{\"actor\":\"live-sim\",\"cause_removed\":true,\"symptom_resolved\":true,\"hold_period_seconds\":600,\"note\":\"Auto-verified live stream\"}" >/dev/null || true
    curl -fsS -X POST "${BASE_URL}/incidents/${inc_id}/closure" \
      -H "Content-Type: application/json" \
      -H "X-Actor-Role: sre-on-call" \
      -d "{\"actor\":\"live-sim\",\"recovery_summary\":\"Auto-recovered in live stream\"}" >/dev/null || true
    status_tag="RESOLVED"
  fi

  echo "${ts} [LIVE] inc=${inc_id} svc=${svc} err=${err_pct}% p99=${p99_ms}ms state=${status_tag} engine=${engine} logs=${log_total} msg=\"${msg}\""
}

echo "[live-sim] Streaming randomized live telemetry to ${BASE_URL} (interval=${INTERVAL_SEC}s, once=${ONCE})"
while true; do
  emit_random_event
  if [ "$ONCE" = true ]; then
    break
  fi
  sleep "$INTERVAL_SEC"
done
