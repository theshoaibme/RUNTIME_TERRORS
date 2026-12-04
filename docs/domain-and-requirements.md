# Domain, Core Decisions, and Requirements (`R1–R17`)

**Source:** [CHA-BAGAN-OPS-AI-statement.docx.md](../CHA-BAGAN-OPS-AI-statement.docx.md) (Sections 2–6, 17–18, Appendices B–D).

---

## 1. Fictional Domain: Kolapata Pay (Section 3)

All entities, locations, people, services, configurations, and telemetry are fictional. Twenty-two services run on Kubernetes behind a service mesh; eight carry the challenge (the other fourteen exist only as background).

### Services and Owners

| Service ID | Service | Owning Team | Notes |
| :--- | :--- | :--- | :--- |
| `payments-api` | Payments API | `TEAM-PAYMENTS` | The service customers call. Returns 503s when a dependency misbehaves. |
| `ledger-service` | Ledger core | `TEAM-LEDGER` | Writes the double-entry ledger. Behind `payments-api`. Usually healthy; not always. |
| `settlement-service` | Settlement | `TEAM-SETTLEMENT` | Batch settlement. Runs on a different schedule from the request path. |
| `kyc-service` | Identity and KYC | `TEAM-RISK` | Called by `payments-api` before authorisation. |
| `notification-service` | Notifications | `TEAM-PLATFORM` | Fan-out to SMS and push. Best-effort; never on the critical path. |
| `fx-rates-service` | FX rates | `TEAM-PLATFORM` | Cached upstream rates. Deliberately near-identical name to `fx-rates-cache`. |
| `fx-rates-cache` | FX rates cache | `TEAM-PLATFORM` | **Separate deployment and separate owner boundary from `fx-rates-service`.** Called by an internal consumer, off the edge request path. Configured with a near-identical `DestinationRule`. |
| `gateway-edge` | Edge gateway | `TEAM-PLATFORM` | The edge request path. Where the user-visible SLI is measured. |

### Control-Plane Objects

| Object | Kind | Notes |
| :--- | :--- | :--- |
| `DestinationRule/ledger-service` | Mesh routing rule | Holds upstream connection pool limits for `ledger-service`. |
| `DestinationRule/ledger-service-canary` | Mesh routing rule | Separate rule for the canary subset of `ledger-service` (enables canary exclusion). |
| `DestinationRule/fx-rates-service` | Mesh routing rule | Live edge-path rule. |
| `DestinationRule/fx-rates-cache` | Mesh routing rule | Near-duplicate; different pool limits, different owner, same name shape. |
| `VirtualService/payments-to-ledger` | Mesh route | Holds per-route timeout and retry policy. |
| `Service/ledger-service` | Kubernetes service | Stable identity that mesh objects refer to. |
| `Deployment/payments-api` | Kubernetes workload | Six replicas in the baseline scenario. |
| `Rollout/payments-api` | Progressive delivery | Canaries 13.6% of traffic under `payments-api` in Scenario B. |

### Configuration Repositories and Controllers

| Repository / Controller | Contents | Notes |
| :--- | :--- | :--- |
| `infra/mesh` | `DestinationRule`, `VirtualService` manifests | Synced by the GitOps controller; read by the platform for change history. |
| `infra/services` | `Deployment`, `Service` manifests | Synced by the same controller, on a different schedule. |
| `GitOps sync controller` | Applies `infra/mesh` to the cluster | Has a self-heal mode. **In one baseline scenario it is enabled and reverts any out-of-band mesh change within 30 seconds.** |

### Severity Levels and Ownership (Sections 3 & 8)

| Severity | Meaning | Who Sets It |
| :--- | :--- | :--- |
| `SEV-1` | User-visible request failures burning a 30-day error budget above the page threshold | Platform, from the computed burn rate |
| `SEV-2` | Degradation confined to a subset: a canary, one pod, one route, or one internal dependency | Platform, from the blast radius |
| `SEV-3` | A configuration or health anomaly with no measured user-visible impact | Platform, on detection |
| `UNATTRIBUTED` | An anomaly was detected but the evidence does not support a specific cause | Platform, on review request |

*Rule:* Report count alone must not determine severity.

### Baseline Boundaries & Out of Scope

**Baseline Boundaries:**
- Edge request path: `gateway-edge → payments-api → {ledger-service, kyc-service, fx-rates-service}`. SLI is measured at `gateway-edge`.
- `settlement-service` and `notification-service` are **off** the edge request path.
- Timestamps carry an explicit UTC offset in ISO 8601 form (e.g., `2026-12-03T02:01:00+06:00`); store normalized to UTC and display in Bangladesh Standard Time (`UTC+6`).
- Configuration changes are simulated in the application (or via Git PR in `R11`).
- Telemetry fixtures in Appendix A must be **replayed** into the platform (loading a fixture is not detecting an incident).

**Out of Scope:**
- Real Kubernetes clusters, real service meshes, and real GitOps controllers (compliant local stand-ins accepted).
- Production-grade mTLS, certificate issuance, and PKI.
- Multi-cluster, multi-region, or cross-zone deployment.
- Capacity planning, cost modelling, and infrastructure spend optimisation.
- A general-purpose chat assistant over your own data.
- Any mandated model, vendor, framework, or agent library.

---

## 2. The Three Core Decisions (Sections 2 & 4.3)

1. **Decision 1 — Is the SLO actually burning, or is the dashboard lying?**
   - **Correct reading:** SLI is the ratio of successful user-visible requests to total user-visible requests, measured at the edge request path, **excluding traffic matched by an active canary route, excluding requests rejected by the mesh's local rate limiter, and excluding retried attempts of a request that already counts as failed**. Must show which exclusions were applied and compute burn rate from the multi-window multi-burn-rate ladder.
2. **Decision 2 — Is the failing service the broken thing?**
   - **Correct reading:** An attributed cause must name the **control-plane object**, the **field within that object**, the **current value**, the **previous value**, and the **change event that introduced the difference**. A cause that names only a service is not a cause. If evidence is insufficient, decline to attribute and request review.
3. **Decision 3 — Can this be fixed automatically, or does a human own it?**
   - **Correct reading:** A change made within the last 30 minutes by an identified human principal, or matching a declared emergency pattern, is **not** auto-reverted—the platform proposes it and waits. Any action another controller will revert must be detected and refused. Only idempotent, reversible actions that do not target a recent human or emergency change may execute without approval.

---

## 3. Required Capabilities: Part I (`R1–R6`, Sections 5–6)

### `R1` — Compute the SLI honestly, and say what you excluded
- Compute per edge-path service; maintain a 30-day error budget per service; report off-edge services on internal metrics.
- **Burn-rate ladder:**

| Tier | Long Window | Short Window | Burns 30-day Budget In |
| :--- | :--- | :--- | :--- |
| 1 | 1 hour | 5 minutes | about 2 days (14.4×) |
| 2 | 6 hours | 30 minutes | about 5 days (6×) |
| 3 | 1 day | 2 hours | about 10 days (3×) |
| 4 | 3 days | 6 hours | about 30 days (1×) |

- Must show each exclusion applied, how many requests each removed, and the indicator recomputed without each exclusion.
- Objective, budget window, ladder thresholds, and exclusion rules must live in configuration (recomputable without code change or re-ingestion).

### `R2` — Attribute the failure to a specific object, field, and change, with evidence
- Link every attribution to concrete evidence: at least one metric series, one log line, and one trace span.
- Distinguish 503 failure modes: upstream connection-pool overflow, host ejection, deadline exceeded, genuine upstream error, and upstream load shedding—plus 429 mesh rate-limit shedding (`x-envoy-ratelimited` / `RL`).
- Include at least one ruled-out alternative. Decline to attribute when evidence is insufficient.

### `R3` — Measure blast radius, separate internal amplification from user-visible impact, and set severity
- List affected services, routes, and user-visible journeys with user-visible request count and error rate.
- Show internal error rate vs user-visible error rate side by side, with retry amplification factor and derived counters.
- Assign severity from Section 3 table; do not charge internal retries to the error budget multiple times.

### `R4` — Propose a remediation from an ordered recovery ladder, with a safety classification
- Ordered ladder (least to most invasive): `retry with backoff` → `refresh` → `circuit-break` → `fall back` → `roll back` → `quarantine` → `escalate to a human`.
- Each action carries: **idempotency class** (`idempotent`, `non-idempotent`, `irreversible`), **reversibility assessment**, and **blast radius**.
- Hold for approval if non-idempotent/irreversible, targets a recent human (< 30 min) or emergency change, or conflicts with a self-healing GitOps controller.

### `R5` — Execute safely, idempotently, and reversibly, and record what happened
- Replaying the same request must not apply the side effect twice; record replays explicitly.
- Record actor, timestamp, justifying evidence, and outcome.
- Never mark resolved on action success; observe the indicator returning to target first.

### `R6` — Prove the whole chain under injected failure, and close only when it is closed
- Run end-to-end across scenarios: detect → attribute → propose → approve → execute → verify → close with budget consumption recorded.
- Escalate (do not loop) if remediation fails.
- Platform status and history must remain readable even when the monitored service is completely down.

---

## 4. Required Capabilities: Part II (`R7–R14`, `R17`, Section 18)

| Stage | Req. | What the Platform Must Do | Judges Should Be Able to See |
| :--- | :--- | :--- | :--- |
| Collect | **R7** | Ingest all three signals through a real **OpenTelemetry Collector** (`otlp` and `prometheus` receivers; `memory_limiter`, `batch`, `resource`, `transform` for semconv normalisation, `tail_sampling` keeping error traces) into one backend per signal | Injected faults noticed: broken `traceparent`, split tail sampler, dropped exemplars; 90 s Collector outage handled in labelled degraded mode without double-counting |
| Observe | **R8** | Evaluate SLOs over **72 h of 1-minute counters**: all four tiers, counter resets, a scrape gap, a **latency SLI**, a **per-merchant SLI**, a low-traffic guard, Occurrences vs Timeslices, OpenSLO or Prometheus-rule export | No-data alert during the gap; merchant `M-1007` at 100% failure inside a healthy aggregate; queueing on latency before the first 503 |
| Correlate | **R9** | Retrieve evidence **by query** (PromQL, LogQL, TraceQL or equivalent); join by `trace_id`, `x-request-id`, exemplars, and normalised labels; bound its own query load | Evidence links open the real query; join failures reported as gaps; orphan `CLIENT` spans used as evidence |
| Attribute | **R10** | Classify every 5xx/429 by **`response_flags × reporter`**; ingest change events from **four sources** (Git, GitOps, Kubernetes audit, feature flags); rank multiple candidates; attribute by mechanism, not recency; separate author, merger, bot, and service account | Variants: stats missing, HTTP/2, ambient waypoint, partial vs full ejection, authorship ambiguity; emergency tied to a change-record ID |
| Remediate | **R11** | Remediate **through Git** as a Saga: safety chain → revert PR → human approval and CI → sync confirmed → verify, each step compensable | Revert conflict resolved as a field-level change; sync window recognised; Flux-style 10-minute silent regression predicted (Figure 10) |
| Verify | **R12** | Record **cause removed** and **symptom resolved** separately, using the R8 evaluator with a hold period | Metastable retry storm (Scenario M) detected; a held load-shedding step instead of a loop |
| Meta | **R13** | Platform emits its own OTel traces, metrics, and logs (a span per stage, tool call, and LLM call), runs **its own SLO** and a dead-man's switch | The three 14B alerts firing and clearing; labelled degraded mode when a backend or the LLM is down |
| Serve | **R17** | Run platform API as **at least two instances behind a free local load balancer** (nginx, HAProxy, Traefik, or Envoy) with health/readiness endpoints reflecting dependency state; worker runs separately; idempotency keys and outbox in shared store | One API instance killed mid-incident: balancer stops routing within health-check interval, UI keeps working, replayed action still applied once |
| Learn | **R14** | Measure **calibration** (attribution precision, correct-abstention rate, evidence-path validity), generate a post-incident review, and reuse operator corrections | One later decision visibly changed by an earlier correction |

*(Note: `R15` and `R16` are documented in [backend.md](./backend.md) and [frontend.md](./frontend.md) under Section 20.)*

---

## 5. Errata and Clarifications to Part I (Section 17)

Part I checks accept either reading if stated; Part II checks use the corrected reading (`fixtures/corrected/`). **P1** changes a required answer, **P2** is technically wrong, **P3** is wording.

| # | Pri | Where | Corrected Reading |
| :--- | :--- | :--- | :--- |
| 1 | P1 | §2 D1, §13 B, A.5, App. C | `0.7%` is a `7×` burn, *outside* `99.9%`. Consistent numbers: `4,242` failing canary requests + `18` of `25,758` stable (`0.07%`) = `4,260 / 30,000` = `14.2%`, edge burn `0.7×`. |
| 2 | P1 | §13 A, App. B | `upstream_cx_overflow` fires first and only queues; `upstream_rq_pending_overflow` counts the 503s (flag `UO`). |
| 3 | P1 | §13 A, §3 | `maxConnections` `200→20` alone gives queueing, not fast 503s; the same commit also lowered `http1MaxPendingRequests`. |
| 4 | P1 | §13 D, App. B | Failed attempts `3,600 / 32,400 = 11.1%`; attempts per failed request `3`; load amplification `total ÷ (total − retry) ≈ 1.08×`. |
| 5 | P1 | R1, A.1, App. C | A 5-minute fixture has no long window; with a clean prior 55 min the 1h burn is `11.8×` (`< 14.4×`). State the assumption used. |
| 6 | P1 | §4.2, App. C | The long window gives significance; the short window (ANDed) makes the alert reset quickly. |
| 7 | P2 | §2, §4.1, R2, App. B | Mesh mechanics: deadline exceeded is `504` (`UT`); ejection is caller's outlier detection (`503 UH`); pool limit is a client-side breaker in `payments-api`'s sidecar, enforced per caller pod, so scaling `6→12` should reduce errors unless limit sits at a shared ambient waypoint; `upstream_cx_pool_overflow` is a different breaker and attempt exhaustion is `URX`. |
| 8 | P2 | §2, §7, §10, A.5, App. B | Logs and traces: Istio's default access log is TEXT with `RESPONSE_FLAGS` (`UC` = connection termination, `UO` = overflow); `CLIENT` span belongs to `payments-api` and missing `ledger-service` `SERVER` span is evidence; `x-envoy-ratelimited` is not a span tag (spans carry `RL`, and 429 is configurable); Istio samples 1% of traces and trims Envoy cluster stats, so handle "evidence unavailable". |
| 9 | P2 | §2 D3, §13 G, R1, §13 B/C | GitOps and exclusions: Git holds the bad value, so the flap is `~0.7% ↔ 14%` with growing self-heal backoff; canary and rate-limited requests are real user failures, so also report canary health and shed rate. |
| 10 | P2 | §2, §13 A | Commit `02:01` / onset `02:05` contradicts a `02:00–02:05` window at `14.2%`; record commit, merge, and sync times separately. |
| 11 | P3 | §2, FAQ, A.4, §13 A, §3 | `22 min` at `14.2%` ≈ `7%` of budget; tiers 3–4 usually ticket; A.4 code applies no exclusions; use `4,260`; "30 s" holds for Argo CD, not Flux; the `fx-rates` trap is label normalisation. |

---

## 6. Appendices B, C, and D

### Appendix B — Mesh & GitOps Semantics Reference

| Signal | Meaning |
| :--- | :--- |
| `upstream_cx_overflow` | Upstream refused a connection because the configured connection-pool limit was reached. |
| `upstream_rq_pending_overflow` | Request rejected because pending-request limit was reached. Leading indicator (and in Part II errata, counts the 503s with flag `UO`). |
| `upstream_rq_retry_overflow` | A retry was refused because the retry limit was reached. |
| `upstream_cx_pool_overflow` | Connection-pool circuit breaker tripped. |
| `upstream_rq_retry / upstream_rq_total` | Retried attempts over total requests. |
| `x-envoy-ratelimited` | Mesh's local limiter shed this request; not an application failure. |
| `outlier_detection.ejections_active` | Hosts ejected by the mesh's outlier detection. |
| `PeerAuthentication mode PERMISSIVE` | Traffic on that path may travel without mTLS. |
| `GitOps self-heal enabled` | Controller reverts any out-of-band change to that object. |

### Appendix C — Worked Error Budget Calculation
- 99.9% objective over 30 days = `0.1%` budget. At `100 req/s`: ~`259,200,000` requests/30d → budget ~`259,200` failed requests.
- 5-minute window at `100 req/s` = `30,000` requests. `14.2%` error rate = `4,260` failed requests (`1.64%` of 30-day budget in 5 minutes).
- `burn rate = observed error rate / (1 - objective) = 0.142 / 0.001 = 142×` (exceeds Tier 1 `14.4×`).

### Appendix D — Glossary
- **Service level indicator (SLI):** Measured ratio of successful user-visible requests to total user-visible requests.
- **Service level objective (SLO):** Target value for the indicator over a stated window.
- **Error budget:** Number or fraction of failures the objective permits in the window.
- **Burn rate:** How much faster than the objective the budget is being consumed.
- **Blast radius:** Set of services, routes, and journeys actually affected.
- **Idempotent:** An action that can be replayed without a second effect.
- **Self-heal:** A controller mode in which manual changes to an object are reverted to the declared state.
- **Emergency pattern:** A declared pattern in commit messages or change records that marks a change as deliberate and human-owned.
- **Ladder level:** Position of an action on the ordered recovery ladder, from retry through escalate.
