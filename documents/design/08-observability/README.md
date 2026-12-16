# Observation and metric dictionary

The scheduler emits ordered records with run ID, sequence, virtual time, kind, entity or link ID and optional trace, parent, correlation and message IDs. Include outcome and reason. Record send, transmission, arrival, admission, processing start, commit and terminal call separately. A trace can contain branches. Render missing parents as gaps. Motion interpolates recorded transit intervals only.

## Measurement rules

Use virtual windows [from,to). Default live view covers the most recent 10 s with one-second buckets. Request metrics use client root calls and explicit Compute workload roots, never forwarded hops. Count outcomes by settlement time. Incomplete calls are a separate gauge excluded from settled denominators. A timeout is a failure. An empty ratio or percentile is unavailable. Default assertion minimum is one eligible sample. Insufficient samples fail the assertion explicitly.

| Metric | Definition |
|---|---|
| in_flight | Accepted root calls still unresolved at a boundary. Also record the peak after each logical transition |
| offered_rps | Root attempts including immediate rejections divided by window seconds |
| throughput_rps | Successful root completions divided by window seconds |
| success_rate | Successful divided by all settled calls including rejections |
| error_rate | Failed divided by settled calls, grouped by reason |
| p99_latency_ms | Successful completion minus emission, sorted, rank ceil(0.99 × n) starting at one |
| queue_wait_ms | Processing start minus arrival for admitted operations |
| service_ms | Completion minus processing start for completed operations |
| cpu_utilisation | Busy core-time divided by configured core-time integrated over the window. Report temporary excess after downsizing |
| queue_utilisation | Time integral of waiting count divided by integrated waiting capacity |
| cache_hit_rate | Hits divided by completed get operations |
| link_bytes_per_second | Encoded bytes finishing transmission divided by window seconds |
| dropped_records | Cumulative display records omitted by retention or consumer overflow |

Declare assertion windows before start. Maintain exact counts and integrals. For short fixtures keep exact percentile samples. For high volume use a bounded histogram per declared window with 1 ms buckets through 10 s and an overflow count. Use all successful settlements for p50, p95 and p99. Report the bucket upper bound and resolution, or above 10 s if the rank falls in overflow. Declare the mode before starting. Fail explicitly on exact sample budget exhaustion. Live histograms include all settlements before trace sampling. Snapshot state only between events. Point checks at t include all work at t. A window ending at t excludes settlements at t.

## Output and retention

Capture stdout and stderr independently per instance, split partial lines and flush tails on close. Preserve stream, virtual time and active trace. Guest log prefixes are plain text. Escape output. Limit lines to 4 KiB, 100 lines/s of host time per entity and 1,000 retained lines per entity. Count truncation and suppression separately.

Keep up to 10,000 recent messages and 300 metric buckets per series. Apply a shared 64 MiB display history ceiling, evict oldest records first and expose the earliest retained sequence. Keep current state separate and page by 100 entries. Cap exact assertion samples at 100,000 per run. For [high volume](../04-simulation-engine/load.md), use aggregate deltas every 50 ms and a bounded separate detail lane. For ordinary workloads stream every 50 ms of wall time or 256 records, whichever comes first. A slow reader gets a gap and fresh snapshot. Assertions and totals precede display eviction. Retain stopped results until replacement or process exit.
