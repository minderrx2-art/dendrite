# Future implementation sequence

No milestone below has been executed. Dependencies describe the earliest useful integration point.

| Milestone | Depends on | Work and exit evidence |
|---|---|---|
| M1 Native path | Design review | Project loader, registry, clock, FIFO, links, echo and CLI. Record peak in-flight calls for a 5,000 request native burst. E1 matches the timeline and unconnected sends fail |
| M2 Isolation trial | SDK and threat model | Isolated build, repeated WASI invocation, cancellation and restart. Resolve D07 and D08 using E6 before enabling guest programs |
| M3 Application path | M1, M2 | SDK, storage, client, balancer, cache and database. E2 returns stored values with both routing policies |
| M4 Failure laboratory | M3 | Scheduling, queue leases, capacity, assertions and CLI reports. E3–E5 pass including boundary checks |
| M5 Workspace | M4 | API, editor, graph, inspection, controls and save/load. Perform all seven experiments from the UI and check CLI parity |
| M6 Release review | M5 | Retention, accessibility, profiling, P10 concurrency trials, workload reports and security review. Publish measured limits and outstanding risks |

## Risk register

| Risk | Signal | Response |
|---|---|---|
| WASM invocation or memory cost | Trial misses instance or timing budgets | Profile wrapper copies and instance footprint, evaluate TinyGo before changing SDK |
| Linux policy unavailable | Worker cannot restrict mounts or resources | Disable guest builds with actionable diagnostic, keep native mode |
| Ambiguous causality | Trace shows invented parents or duplicate replies | Audit correlation ownership against E1 and E2 |
| Time ordering regression | Crash and commit produce inconsistent results | Treat phase ordering as a contract and add a minimal fixture |
| Measurement distortion | Slow subscriber changes counts | Check synchronous aggregation and bounded handoff |
| UI complexity | First echo requires editing source or opening settings | Review the empty canvas and automatic workload journey |
| Scale shortfall | 50-service run falls behind or exceeds memory | Publish measured envelope and profile before expanding entity library |

## Review checklist

- Walk through E1 and E2 by hand using only documented defaults. Check every displayed number against a recorded transition.
- Review service ownership, effect timing and recovery with E3–E5. Cross-check assertions against the metric dictionary.
- Confirm rejected builds cannot start a run. Treat E6 and performance targets as unverified until measured.
- Keep proposed defaults in the decision register. Record evidence and update examples before promoting any choice to a guarantee.
