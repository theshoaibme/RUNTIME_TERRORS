# CHA-BAGAN OPS AI — Judge Demo Narration Script (Google Docs Ready)

1. Welcome to CHA-BAGAN OPS AI. We are signed in as Tanvir Ahmed, SRE On-Call, with all thirty-five domain, port-contract, and chaos tests passing in the backend.

2. In Step one, we select Scenario B, Canary is failing, and click Replay. Let us open the True Errors page to inspect the exclusions breakdown.

3. Even though the raw error rate is fourteen point two percent, our engine excludes four thousand two hundred forty-two canary requests. The true user SLI is ninety-nine point nine three percent at zero point seven x burn, so it will not page. Toggling Canary off immediately recalculates SLI to eighty-five point eight percent at one hundred forty-two x burn, proving live calculation with zero hardcoding.

4. In Step two, we return to Overview and replay Scenario A, Connection pool collapsed. Edge SLI drops to eighty-five point eight percent with one hundred forty-two x long and one hundred fifty-six point two x short burn rate at SEV-1. Opening the Notification Bell shows Alert one actively firing with live values.

5. On the Root Cause page, attribution proves the fault is not payments-api itself, but DestinationRule ledger-service where tcp maxConnections dropped from two hundred to twenty. Below, Evidence and Trace tabs show upstream_rq_pending_overflow metrics, logs, trace spans, and ruled-out alternatives.

6. In Step three, on the Recovery page, we inspect the eight Safety Checks and ordered Recovery Steps with clear idempotency, reversibility, and blast radius. We execute Approve, Run Fix, Verify Fix, and Close Case in strict order until the incident is Resolved. Closing without verification is blocked, and duplicate requests with the same idempotency key execute only once.

7. In Step four, we test when the system refuses to act automatically. In Scenario F, Human Recency under thirty minutes holds the fix for human approval. In Scenario G, Self-Heal Ownership refuses automated edits when a GitOps controller is active, preventing flapping loops and firing Alert three.

8. In Step five, on AI Control, we see Control Levels L0 through L3 and the Kill Switch. Replaying Scenario Q, Prompt injection, and clicking Run Agent triggers Guardrail Input Blocked, quarantining hidden hacking instructions inside commit messages.

9. Now we replay Scenario R, Faulty model, and swap the live Reasoning adapter from rules to Fault without changing code. Running the agent triggers Output guardrails in steps five through seven, Tool guardrail blocking delete_namespace in step eight, and Budget guardrail stopping the loop in step nine, safely escalating the incident.

10. In Step six, toggling Bangla in the top bar switches the entire UI, charts, tables, and notifications into Bangla. Enabling Read-Only Mode in the sidebar immediately disables all mutation buttons like Approve, Run Fix, and Close Case.

11. Finally, our public OpenAPI three point one documentation at slash docs lets anyone test all fifty-six endpoints live, while role switching dynamically scopes navigation across SRE, Platform Engineer, Service Owner, and Manager, all backed by thirty-five passing automated tests.
