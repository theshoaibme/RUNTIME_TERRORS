#!/usr/bin/env bash
set -euo pipefail

# Interactive high-traffic real-time incident & live-log generator.
# Usage:
#   make incidence
#   ./scripts/incidence.sh
#   ./scripts/incidence.sh --service=edge-gateway --once
#   ./scripts/incidence.sh --service=all --interval=2

BASE_URL="${API_BASE_URL:-http://localhost:4001}"
INTERVAL_SEC="${INTERVAL_SEC:-3}"
ONCE=false
SELECTED_SERVICE=""

for arg in "$@"; do
  case "$arg" in
    --once) ONCE=true ;;
    --service=*) SELECTED_SERVICE="${arg#--service=}" ;;
    --interval=*) INTERVAL_SEC="${arg#--interval=}" ;;
  esac
done

export NO_PROXY="${NO_PROXY:-localhost,127.0.0.1}"

# ANSI Colors (auto-disabled if NO_COLOR is set)
if [ -z "${NO_COLOR:-}" ]; then
  C_RESET="\033[0m"
  C_BOLD="\033[1m"
  C_DIM="\033[2m"
  C_CYAN="\033[36m"
  C_BLUE="\033[34m"
  C_GREEN="\033[32m"
  C_YELLOW="\033[33m"
  C_RED="\033[31m"
  C_MAGENTA="\033[35m"
else
  C_RESET="" C_BOLD="" C_DIM="" C_CYAN="" C_BLUE="" C_GREEN="" C_YELLOW="" C_RED="" C_MAGENTA=""
fi

SERVICES_JSON=$(curl -fsS "${BASE_URL}/services")
SERVICES=()
while IFS= read -r line; do
  [ -n "$line" ] && SERVICES+=("$line")
done < <(printf '%s' "$SERVICES_JSON" | bun -e 'const d = JSON.parse(await Bun.stdin.text()); for (const s of d.services ?? []) console.log(s.id);')

if [ "${#SERVICES[@]}" -eq 0 ]; then
  echo "[incidence] No services returned from ${BASE_URL}/services" >&2
  exit 1
fi

if [ -z "$SELECTED_SERVICE" ]; then
  echo ""
  printf "${C_BOLD}${C_CYAN}╔════════════════════════════════════════════════════════════════╗${C_RESET}\n"
  printf "${C_BOLD}${C_CYAN}║  CHA-BAGAN OPS AI — Real-Time High-Traffic Incident Generator  ║${C_RESET}\n"
  printf "${C_BOLD}${C_CYAN}╚════════════════════════════════════════════════════════════════╝${C_RESET}\n"
  printf "${C_BOLD}Select target service:${C_RESET}\n"
  for i in "${!SERVICES[@]}"; do
    printf "  ${C_CYAN}%2d)${C_RESET} ${C_BOLD}%s${C_RESET}\n" "$((i + 1))" "${SERVICES[$i]}"
  done
  ALL_INDEX=$(( ${#SERVICES[@]} + 1 ))
  printf "  ${C_MAGENTA}%2d)${C_RESET} ${C_BOLD}${C_MAGENTA}All services (random per burst)${C_RESET}\n" "$ALL_INDEX"
  printf "${C_YELLOW}Enter choice [1-%d]: ${C_RESET}" "$ALL_INDEX"
  read -r choice

  if ! [[ "$choice" =~ ^[0-9]+$ ]] || [ "$choice" -lt 1 ] || [ "$choice" -gt "$ALL_INDEX" ]; then
    echo "[incidence] Invalid selection: $choice" >&2
    exit 1
  fi

  if [ "$choice" -eq "$ALL_INDEX" ]; then
    SELECTED_SERVICE="all"
  else
    SELECTED_SERVICE="${SERVICES[$((choice - 1))]}"
  fi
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
  "High-traffic upstream connection pool saturation on ingress"
  "Sustained 503/504 tail latency spike under peak load"
  "Retry amplification storm across downstream pods"
  "Mesh local rate-limit threshold breached during traffic surge"
  "Canary rollout error spike detected under production load"
)

rand_range() {
  local min=$1
  local max=$2
  echo $(( min + (RANDOM % (max - min + 1)) ))
}

emit_incident_burst() {
  local svc="$SELECTED_SERVICE"
  if [ "$svc" = "all" ]; then
    svc="${SERVICES[$((RANDOM % ${#SERVICES[@]}))]}"
  fi

  local field="${CHANGE_FIELDS[$((RANDOM % ${#CHANGE_FIELDS[@]}))]}"
  local msg="${FAULT_MESSAGES[$((RANDOM % ${#FAULT_MESSAGES[@]}))]}"
  local err_pct
  err_pct="$(rand_range 4 24).$(rand_range 0 9)"
  local p99_ms
  p99_ms=$(rand_range 350 1950)
  local total_req
  total_req=$(rand_range 1000 2000)
  local canary
  canary=$(rand_range 10 80)
  local ratelimit
  ratelimit=$(rand_range 10 60)
  local retries
  retries=$(rand_range 25 140)
  local ts
  ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

  local emu_res
  emu_res=$(curl -fsS -X POST "${BASE_URL}/emulate" \
    -H "Content-Type: application/json" \
    -d "{\"serviceId\":\"${svc}\",\"errorRatePct\":${err_pct},\"latencyP99Ms\":${p99_ms},\"totalRequests\":${total_req},\"canaryRequests\":${canary},\"rateLimitedRequests\":${ratelimit},\"retryRequests\":${retries},\"changeObject\":\"${svc}\",\"changeField\":\"${field}\",\"summary\":\"${msg}\"}")

  read -r inc_id scenario_id plan_id act_id act_name act_target req_app < <(printf '%s' "$emu_res" | bun -e '
    const d = JSON.parse(await Bun.stdin.text());
    const inc = d.incidents?.[0] ?? {};
    const act = inc.plan?.actions?.[0] ?? {};
    console.log([inc.id ?? "", inc.scenarioId ?? "", inc.plan?.id ?? "", act.id ?? "", act.action ?? "", act.target ?? "", Boolean(act.requiresApproval)].join(" "));
  ')

  if [ -z "$inc_id" ]; then
    echo "${ts} [WARN] svc=${svc} emulate failed"
    return
  fi

  # Run bounded agent analysis
  curl -fsS -X POST "${BASE_URL}/incidents/${inc_id}/agent/run" \
    -H "X-Actor-Role: sre-on-call" >/dev/null || true

  local state_label="ACTIVE"
  if [ $((RANDOM % 2)) -eq 0 ] && [ -n "$plan_id" ] && [ -n "$act_id" ]; then
    if [ "$req_app" = "true" ]; then
      curl -fsS -X POST "${BASE_URL}/incidents/${inc_id}/approvals" \
        -H "Content-Type: application/json" \
        -H "X-Actor-Role: platform-engineer" \
        -d "{\"plan_id\":\"${plan_id}\",\"action_id\":\"${act_id}\",\"decision\":\"approve\",\"actor\":\"incidence-sim\"}" >/dev/null || true
    fi
    curl -sS -X POST "${BASE_URL}/incidents/${inc_id}/actions" \
      -H "Content-Type: application/json" \
      -H "X-Actor-Role: sre-on-call" \
      -d "{\"plan_id\":\"${plan_id}\",\"action_id\":\"${act_id}\",\"action\":\"${act_name}\",\"target\":\"${act_target}\",\"idempotency_key\":\"inc-${inc_id}\",\"actor\":\"incidence-sim\"}" >/dev/null || true
    curl -fsS -X POST "${BASE_URL}/workers/tick" \
      -H "X-Actor-Role: platform-engineer" >/dev/null || true
    curl -fsS -X POST "${BASE_URL}/incidents/${inc_id}/verification" \
      -H "Content-Type: application/json" \
      -H "X-Actor-Role: sre-on-call" \
      -d "{\"actor\":\"incidence-sim\",\"cause_removed\":true,\"symptom_resolved\":true,\"hold_period_seconds\":600,\"note\":\"Auto-verified high-traffic incident\"}" >/dev/null || true
    curl -fsS -X POST "${BASE_URL}/incidents/${inc_id}/closure" \
      -H "Content-Type: application/json" \
      -H "X-Actor-Role: sre-on-call" \
      -d "{\"actor\":\"incidence-sim\",\"recovery_summary\":\"Auto-closed high-traffic incident\"}" >/dev/null || true
    state_label="RESOLVED"
  fi

  local ctr_json logs_json engine
  ctr_json=$(curl -fsS "${BASE_URL}/slo/counters?scenario=${scenario_id}&service=${svc}")
  logs_json=$(curl -fsS "${BASE_URL}/logs?incidentId=${inc_id}&limit=4")
  engine=$(printf '%s' "$ctr_json" | bun -e 'const d = JSON.parse(await Bun.stdin.text()); console.log(d.nativeMetrics?.engine ?? "ts");')

  if [ "$state_label" = "RESOLVED" ]; then
    state_colored="${C_BOLD}${C_GREEN}RESOLVED${C_RESET}"
  else
    state_colored="${C_BOLD}${C_RED}ACTIVE${C_RESET}"
  fi

  printf "${C_DIM}%s${C_RESET} ${C_BOLD}${C_RED}[INCIDENT]${C_RESET} ${C_CYAN}%s${C_RESET} svc=${C_BOLD}${C_BLUE}%-18s${C_RESET} req=${C_BOLD}%s${C_RESET} err=${C_RED}%s%%${C_RESET} p99=${C_YELLOW}%sms${C_RESET} state=%b engine=${C_MAGENTA}%s${C_RESET}\n" \
    "$ts" "$inc_id" "$svc" "$total_req" "$err_pct" "$p99_ms" "$state_colored" "$engine"

  # Stream latest real-time log lines for this incident with color-coded levels & categories
  printf '%s' "$logs_json" | bun -e '
    const d = JSON.parse(await Bun.stdin.text());
    const R = process.env.NO_COLOR ? "" : "\x1b[0m";
    const DIM = process.env.NO_COLOR ? "" : "\x1b[2m";
    const CYAN = process.env.NO_COLOR ? "" : "\x1b[36m";
    const GREEN = process.env.NO_COLOR ? "" : "\x1b[32m";
    const YELLOW = process.env.NO_COLOR ? "" : "\x1b[33m";
    const RED = process.env.NO_COLOR ? "" : "\x1b[31m";
    const MAG = process.env.NO_COLOR ? "" : "\x1b[35m";
    const BLUE = process.env.NO_COLOR ? "" : "\x1b[34m";
    const lvlColor = (l) => l === "ERROR" || l === "BLOCKED" ? RED : l === "WARN" ? YELLOW : GREEN;
    const catColor = (c) => c === "service" ? BLUE : c === "worker" ? GREEN : c === "agent" ? MAG : c === "platform" ? YELLOW : CYAN;
    for (const l of (d.logs ?? []).slice(0, 4)) {
      console.log(`   ${DIM}↳ [${l.timestamp}]${R} ${catColor(l.category)}${l.category}${R}/${lvlColor(l.level)}${l.level}${R} ${CYAN}(${l.source})${R}: ${l.message}`);
    }
  '
}

printf "${C_DIM}[incidence]${C_RESET} Target=${C_BOLD}${C_CYAN}%s${C_RESET} | Backend=${C_BLUE}%s${C_RESET} | Interval=${C_YELLOW}%ss${C_RESET}\n" "$SELECTED_SERVICE" "$BASE_URL" "$INTERVAL_SEC"
while true; do
  emit_incident_burst
  if [ "$ONCE" = true ]; then
    break
  fi
  sleep "$INTERVAL_SEC"
done
