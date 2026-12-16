# Decision register

**Confirmed** records the brief and subsequent product choices. **Proposed** is the working design used throughout this handbook. **Validate** requires future evidence before relying on the choice. **Deferred** is outside MVP.

| ID | Status | Decision and rationale | Alternative, cost and review trigger |
|---|---|---|---|
| D01 | Confirmed | Linux-first local Go service, browser and headless CLI keep one execution model | Revisit container distribution for other platforms |
| D02 | Confirmed | A newly linked plain Compute pair gets a visible removable one-shot request. Echo requests only, so the exchange terminates | Repeating traffic requires an explicit workload |
| D03 | Confirmed | Pause, resume and speed changes preserve observation-only runs | Revisit stepping after event-level inspection is usable |
| D04 | Proposed | One heap and serial mutation owner simplify accounting and safe inspection | Parallel simulation adds coordination. Review if profiling identifies scheduling as the limit |
| D05 | Proposed | Direct neighbours and explicit forwarding make paths auditable. JSON objects keep payloads readable | Reconsider routed links or binary encoding for demonstrated use cases |
| D06 | Proposed | Compute owns application effects. Balancer owns forwarding. Queue owns redelivery | Generic middleware risks duplicate actions. Review for new programmable entities |
| D07 | Validate | Standard Go WASI reactor and wazero retain familiar syntax and isolate instances | Compare TinyGo if startup, memory or repeated calls fail the runtime trial |
| D08 | Validate | Restricted Linux compiler worker using Bubblewrap plus resource controls avoids a mandatory daemon | Evaluate a dedicated VM if isolation tests fail. Never silently run unrestricted |
| D09 | Proposed | React, TypeScript, Vite, React Flow and Monaco cover graph editing and source diagnostics | Custom canvas and editor increase maintenance. Review keyboard access and bundle cost |
| D10 | Proposed | Zustand for editor state, virtualised log rows and ECharts for bounded series | Terminal emulation adds shell semantics. Revisit rendering if telemetry stalls interaction |
| D11 | Proposed | YAML project, separate Go and layout files support readable diffs | A single JSON export simplifies transfer. Revisit after round-trip tests |
| D12 | Proposed | Go net/http, JSON commands and batched WebSocket observations separate control from high-volume traffic | Polling is simpler but loses fine-grained updates. Review slow-reader tests |
| D13 | Proposed | Fixed operation costs, FIFO admission and explicit commit boundaries allow hand calculation | Scripted CPU consumption complicates ordering. Review after saturation tests |
| D14 | Proposed | Go tests, Vitest and Playwright cover kernel, view models and browser journeys | Reassess if headless and browser results diverge |
| D16 | Validate | Target 5,000 concurrent simulated roots, using client groups and aggregate telemetry | Test 10,000 separately. Measure throughput and host pace independently |
| D15 | Deferred | Public hosting, shared projects and historical telemetry require separate trust and persistence designs | Reopen only with an explicit product scope change |

Numeric budgets, benchmark targets and example timings are proposals. Promote a validation item only after recording the environment, measured result, failure cases and decision in this register.
