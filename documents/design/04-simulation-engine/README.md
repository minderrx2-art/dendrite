# Simulation semantics

## Ordering

Use integer nanoseconds internally. Display milliseconds. Reject negative durations, overflow and zero recurring intervals. Start at zero. Order the heap by virtual time, phase then monotonically assigned sequence. At the same instant process these phases in order.

1. Scheduled scenario changes in declaration order.
2. Expiries, visibility deadlines and request timeouts.
3. Operation completions and commits.
4. Packet arrivals, workload emissions and application timers.
5. FIFO admission to available slots.
6. Point assertions and snapshots after work at that instant.

Require positive processing time and positive effective link delay. A local completion may enqueue new work for admission at the same instant. A timeout wins a tie with a response completion. A crash wins a tie with a commit. Initialise services in name order before the first scheduled change. A fixed run processes events through its duration inclusive, takes a final snapshot and marks outstanding calls unfinished. Stop ends at a safe boundary without draining work.

## Processing and capacity

Arrival enqueues one copied envelope. Reserve available slots for waiting work before checking overflow, including simultaneous arrivals. Reject excess arrivals in sequence order. A free slot serves the oldest waiting item. Reserve resources until its completion. At completion evaluate the handler against current committed state, validate and apply its staged mutations, publish resulting sends and release the slot. Simultaneous completions observe earlier commits in sequence order. Guest execution time does not advance the virtual clock.

| Resource | Accounting and saturation |
|---|---|
| CPU | One operation occupies one core for its configured service time. Slots are the lesser of cores and concurrency. Lowering capacity allows existing work to finish |
| Mailbox | Waiting count excludes active work. Overflow rejects the arrival and records overload |
| Memory | Charge encoded envelope bytes from arrival to completion plus stored volatile key and value bytes. Reject admission or mutation beyond capacity |
| Storage | Charge committed UTF-8 keys and encoded values or durable job bodies. Replacements charge the net change. Reject writes exceeding capacity |
| I/O | Per-slot operation cost plus rounded-up bytes divided by configured bytes/s. Default unlimited throughput. Charge request bytes on writes and stored bytes sampled at admission on reads |
| Connections | Database pool caps active operations. Balancer outstanding limit caps forwarded calls until reply or timeout |
| Network | Directional serialisation followed by propagation, per [network rules](../06-networking/README.md) |

Four slots at 20 ms per operation can complete 200 operations/s with no competing work. At 300/s, 100 waiting places fill in roughly one second. Requests requiring several handlers consume several operations.

## Workloads and pacing

A one-shot emits once at its start. A constant rate emits immediately, then at integer offsets floor(n × 1 s / rate). Steps reset the rate at their start. Segments are half-open. A temporary rate spike is a bounded step. A [burst](load.md) is a simultaneous batch. For a ramp emit on each whole accumulated request under the linear rate curve, starting at zero accumulated requests. Repeat a profile at its positive period with no overlapping cycles. Generate only the next emission per source. Seed independent link and guest random streams from run seed and stable ID. Record the chosen seed. Exact replay is outside scope.

Continuous runs default to 1×. Map virtual deltas to monotonic host time, rebase after pause or speed changes and report lag without skipping events. Sleep interruptibly when idle. Headless tests advance directly to the next event. Proposed host ceilings are 500,000 pending events and 250,000 events at one instant, subject to the run memory budget. Track high-water marks. A finite burst counts each logical event toward the limit. On breach fail the run explicitly with the triggering event and partial results.

## Failures

A crash invalidates the generation, cancels local timers, outstanding calls, waiting and active work and discards volatile state. Keep committed durable state. Restart creates a fresh instance, resets counters local to the application and runs startup logic. Run-level telemetry survives. Never revive cancelled completions. A new run restores project initial data.

Packets already sent remain in the network. Resolve availability at arrival. Responses to a dead generation cannot satisfy new calls. An unavailable destination drops arrivals. A partition disables all crossing links. Latency, loss and capacity changes affect new reservations. Disk outage blocks durable operations at completion until restored, preserving committed data. Reject invalid schedules such as restarting an already running entity during validation where statically known. Record unexpected redundant transitions as no-ops.
