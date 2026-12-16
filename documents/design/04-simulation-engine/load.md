# Thousands of simultaneous requests

Dendrite should help a learner explain a slow request and an engineer evaluate a proposed change under the same workload. Start with two client groups and one shared architecture. Keep the small echo experiment as a way to learn the controls.

**Proposed MVP target** · 5,000 simultaneous root requests, with a 10,000 request stretch trial. Both are unverified. Count requests independently of the 25 and 50 service topology targets. A pair of client nodes can represent thousands of users.

## What to measure

| Quantity | Definition | Example |
|---|---|---|
| Concurrent requests | Accepted root calls awaiting a terminal outcome, including network, waiting and processing time | A burst of 5,000 can have 5,000 in flight at virtual time zero |
| Offered rate | Attempts per virtual second, including rejections | 5,000 attempts/s spread evenly over a second |
| Goodput | Successful root completions per virtual second | Failed attempts contribute zero |
| Internal work | Child calls, timers, acknowledgements and processing events | One root can cause many operations |
| Host speed | Virtual seconds advanced per wall second | A slow host can take longer to compute the same virtual result |

In steady state with stable flows, 5,000 completions/s at a mean residence time of 100 ms implies about 500 in flight on average. Sustaining 5,000 in flight at that latency takes about 50,000 completions/s. A burst has different dynamics. Plot request counts directly.

## Workload editor and project rows

Choose one mode per row. Combine rows for distinct client populations. Always preview group size, peak possible pending calls, duration and timeout.

```yaml
workloads:
  - {from: mobile, to: lb, op: get, at: 0s, burst: 2500, timeout: 2s}
  - {from: desktop, to: lb, op: get, at: 0s, burst: 2500, timeout: 2s}
```

| Mode | Scheduling rule | Question |
|---|---|---|
| Burst | Emit the whole count at one instant. Each request gets its own ID | Can the design absorb a launch spike? |
| Concurrency | Start N virtual users together. Each has one unresolved call. After settlement issue its replacement following think time | What throughput can a fixed population sustain? |
| Rate | Schedule independently of completions using the existing steps or ramps | When do arrivals overtake capacity? |

For a sustained run replace each burst field with **concurrency** of 2,500, **think_time** of 0 ms and **duration** of 60 s. Stop issuing at the duration boundary and allow 2 s to drain. On immediate rejection delay that user's next attempt by at least 1 ms to avoid an infinite same-time loop. Never replace a request twice. Report achieved concurrency, including shortfalls. A rate test must keep its arrival schedule even when overloaded. Unspecified payload defaults to an empty object. For the worked example, assign a unique profile key to each root in emission order.

## E7 — Find the bottleneck

Two groups each send 2,500 requests at zero. A round-robin balancer forwards to four VMs. Each Go handler looks up the profile, reads through to the database on a miss and waits for cache fill. Every request publishes one audit job and waits for the queue acknowledgement before replying. The queue retains these jobs throughout the run.

- Use keys 1 through 5,000 in order, mobile first. Preload all except multiples of ten into cache and all keys into the database. Use 512 byte objects, 60 s TTL and a fresh initial state for each run.
- Give each client, balancer and cache 512 operation slots. Each VM and the job queue have 128 slots. Database has 64 cores and concurrency 64. Compare connection limits of 8 and 64 with every other input fixed.
- Set each mailbox, balancer outstanding limit and durable queue capacity to 6,000. Use 2 s timeouts for all calls, 1 ms links with unlimited bandwidth, no loss or jitter, 1 ms processing per operation except 5 ms reads. For equal timestamps use project order, then sequence. End at 2 s.
- First predict the bottleneck. Then inspect database waiting time, response latency, actual failures and job count. Select request 5,000 before starting to keep its complete trace. Repeat from the same input with only the connection limit changed.

| Sketch based on FIFO timing | 8 connections | 64 connections |
|---|---:|---:|
| Peak root calls in flight | 5,000 | 5,000 |
| Median latency | 36 ms | 36 ms |
| p99 latency | 309 ms | 64 ms |
| Peak waiting for a DB slot | 468 | 247 |
| Request 5,000 waiting for a DB slot | 294 ms | 20 ms |
| Final completion | 339 ms | 66 ms |

These figures come from the animation's simplified schedule of fixed routes, per-hop delays and FIFO slots. They are illustrative, pending engine validation. The median hides most of the change because 90% of requests hit cache. More connections help here because spare database execution capacity exists. Repeat with eight database cores to see why more connections alone may have no effect.

## Inspecting load

At high volume show per-link rates and directional counts, service utilisation, waiting depth, in-flight roots, failures and a latency distribution. Use bounded visual markers for traffic. Label the represented interval and count. Zoom to one trace for individual payloads and correlated Go callbacks. Keep at most 16 selected root traces under a shared 8 MiB detail budget within the display ceiling. Mark truncation. Sample other detail by stable trace ID, initially one in 100. Display sampling coverage. Preserve exact outcome totals even if the browser disconnects.

For architecture reviews, compare a saved input with a single controlled edit across two fresh runs. Include the resolved project revision, workload, seed, limits, virtual duration and results in each CLI report. Compare exported summaries side by side. Treat the simulated results as hypotheses to check against measured workloads before making production capacity decisions.

## Capacity and correctness

Use compact request records, a pending-call table keyed by ID and shared immutable payload bytes. Keep simulated users as state records. Each VM owns one guest instance with per-request state keyed by correlation ID. Schedule service completions on slots. Keep authority in one ordered scheduler. Collapse repeated same-time emission and admission bookkeeping into bounded batches while preserving each request's identity, event order and individual outcome. Remove settled timers promptly. Check cancellation between batches of at most 256. Coalesce snapshots before streaming.

Separate simulated overload from host exhaustion. A configured full mailbox produces a simulated rejection. An exhausted host budget marks the run incomplete with an explicit reason. Never silently reduce offered traffic or pass a capacity assertion on partial data.

## Release evidence

1. Verify E7 has exactly 5,000 outstanding roots before the first delivery, 5,000 successful settlements, 4,500 hits, 500 reads and 5,000 committed jobs per run. Confirm the selected trace and include median, p95, p99 and maximum. Investigate timing differences against the model before changing expectations.
2. Run the 60 s concurrency profile against native echo through the same balancer and four VMs. Give each VM 32 slots and 10 ms cost. Use the E7 limits otherwise. Require 5,000 outstanding at event boundaries through steady state after replacements, zero lost or duplicate outcomes and zero remaining after drain. Repeat with a Go echo handler. Measure host speed separately.
3. Run the same echo setup at 5,000, 10,000 and 20,000 **total** arrivals/s for 10 s each, split evenly. At 20,000/s expect pressure above the VM pool's ideal 12,800 operations/s. Record waiting, rejection and recovery after dropping to 5,000/s. Report attempted = successes + failures + unresolved, counting immediate rejections as failures.
4. Repeat with a slow viewer, normal viewer and CLI alone. Record peak RSS, event backlog, wall duration, virtual speed and control latency. Require equal outcome totals for fixed inputs with no host faults. Target p95 control acknowledgement under 250 ms and stay within the documented host budgets. Report whether 1× is attainable separately.
5. Double the E7 population for the stretch trial, scale all count limits and key ranges accordingly, and check for resource exhaustion. Publish the tested envelope including machine details. Never infer support from entity count or from a video.
