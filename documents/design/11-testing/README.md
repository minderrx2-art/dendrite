# Verification catalogue

All checks are planned. [Experiment scripts](experiments.md) give the inputs and expected outcomes. Use Go tests for model and integration checks, Vitest for view state and Playwright for browser journeys. Compare visible results with engine snapshots for the same run.

| Requirement | Checks and evidence |
|---|---|
| P1 | E1, keyboard-only creation, one-shot removal survives reload, no automatic repeat |
| P2 | Round-trip E2 with layout and programs, preserve unknown-version original on rejection, stale save conflicts |
| P3 | E2 routing override and fallback, E6 diagnostics, generated signatures match registry and host validation |
| P4 | E2 and E5, missing key, LRU replacement, TTL equality, stale lease, full queue and lost acknowledgement |
| P5 | E3 and E4, crash at commit, loss at 100%, directional bandwidth contention, partition and healing |
| P6 | Pause with pending work, verify stable time, reject edits via UI and API, resume at all speeds, disconnect and recover with gap |
| P7 | E2 window, deliberately fail threshold, empty sample, timeout at boundary, incomplete stop and CLI exit codes |
| P8 | E6 and every [threat-model check](../10-security/README.md), including unavailable isolation and clean restart |
| P9 | Both benchmark profiles below, compare attached, detached and slow viewers |
| P10 | [E7 and sustained load](../04-simulation-engine/load.md), 5,000 simultaneous roots, rate sweep and 10,000 stretch trial |

Additional invariants include no successful response counted twice, no mailbox growth beyond limits, no callback from a stale generation, no unconnected delivery and no assertion changes under display eviction. Test ordering with controlled zero-jitter fixtures. Randomised runs check invariants and tolerance bands.

## Benchmark proposals

These two profiles measure topology size. Measure request concurrency separately with P10. Count services only. Use five or ten independent lanes of client → balancer → Compute → cache and Compute → database. Serve cache-aside from 100 seeded keys per lane, cycling in order. Use the E2 handler, 60 s TTL, default service costs, four cores and concurrency four per service, 100 waiting places, 1 ms links, 10 MiB/s each direction. Payloads include padding to the stated encoded object size. Seed 42. No guest logging beyond one line per root.

| Profile | Offered load | Payload | Duration |
|---|---|---|---|
| 25 services, five guests | 20/s per lane, 100/s total | 512 B | 5 min at 1× |
| 50 services, ten guests | 20/s per lane, 200/s total | 1 KiB | 30 min at 1× |

Repeat each three times after one warm-up. Record CPU, RAM, kernel, browser, toolchain, cold build, peak RSS, event rate, guest time, pending depth, retained bytes, loss counters, throughput and p99. Include one subscriber stalled for 30 s. Sample every second. Use a separate 60 s run with 5× offered load to observe saturation and bounded queues.

Proposed normal-load gates are zero unexplained failures, no host limit violation, effective pace ≥0.95×, p95 control acknowledgement under 250 ms and no sustained history growth after caps. Compare final two equal one-minute intervals after warm-up for retained bytes and RSS. Investigate RSS growth above 10%. Under overload require responsiveness, accounting and bounded memory. Publish actual measurements before claiming support.
