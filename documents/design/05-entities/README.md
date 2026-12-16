# Entity contracts

Defaults apply unless overridden by a row below. One core, concurrency one, FIFO mailbox of 100 waiting messages, 64 MiB simulated memory, 256 MiB durable capacity where applicable, 1 ms per inbound operation including responses. Positive capacities and costs are required. Emission at a scheduled instant has no additional CPU cost. All endpoints log lifecycle, admission, operation outcome and faults with entity, virtual time and trace. Each exposes status, queue depth, slot utilisation, byte counts and operation totals.

All operations below carry JSON objects. A response contains the specified result or an error code. Mutations and acknowledgements follow [commit ordering](../04-simulation-engine/README.md). All services lose inboxes, timers and pending calls on crash. All restore configured initial data on a new run only. Only Compute and Balancer accept Go.

## Client

- **Inputs.** Target neighbour, operation, payload, timeout and schedule. Idle until configured. One Client can represent a group of virtual users. Track pending roots per user, independent of response processing slots. Emit one request per scheduled item. Track request ID, start and deadline.
- **State and recovery.** Expose outstanding count and last result. Crash marks pending client calls failed. Skip emissions while down and resume at the next scheduled instant without catch-up.
- **Evidence.** Count offered, successful, rejected, failed and timed-out calls and latency. Log the terminal reason. A dropped request must time out exactly once.

## Compute

- **Inputs.** Accept application requests. With no OnMessage handler echo the original object once. Responses resolve pending calls and never enter OnMessage. A handler replaces echo for requests.
- **State and recovery.** Expose SDK Memory and Disk. Globals and Memory vanish on crash. Committed Disk survives. Inspect timers and pending IDs. A guest trap fails this service until restart.
- **Evidence.** Log received and sent IDs, guest streams and faults. Count callbacks and deadlines. The first-pair workload targets B from A at zero with operation echo and payload {"text":"hello"}. Expect a single reply.

## Load balancer

- **Inputs.** Outbound Compute neighbours in project link order. Default round robin over available backends, 100 outstanding calls, 500 ms child timeout. Availability uses engine running status and enabled direct link. No active probes. SelectBackend may choose an eligible target. Invalid selection logs a warning and falls back.
- **State and recovery.** Track cursor, eligible names and child → upstream mapping. Advance cursor after a default choice. Forward the original operation and payload once. Relay the first result or error. Return unavailable when no candidate exists and busy when full. No automatic retry. Crash clears mappings and resets cursor.
- **Evidence.** Expose selections by backend, active calls and timeout totals. Two healthy targets receive alternating default requests. Notification hooks cannot cause a second forward.

## Cache

- **Inputs.** get(key) returns hit plus value or miss. set(key,value,ttl?) replaces atomically and acknowledges. delete(key) reports whether present. Default TTL 60 s from commit, capacity 10,000 entries. Expire before lookup at equality. A stale expiry cannot delete a replacement.
- **State and recovery.** Volatile map, expiry and least-recently-used order. Hits and inserts refresh recency. Evict oldest until count and memory fit. Reject individually oversized entries without eviction. Crash clears entries.
- **Evidence.** Expose keys, values, remaining TTL, hits, misses, expirations and evictions. A hit during database downtime needs no database message.

## Database

- **Inputs.** read(key) returns found and value, write(key,value) upserts, delete(key) reports whether present. Defaults are 5 ms read, 15 ms write or delete, 10 connections subject to slot limits. Start from configured records.
- **State and recovery.** Durable key-value records. Acknowledge after commit. Full disk or unavailable storage returns an error with no mutation. A lost acknowledgement does not undo a write.
- **Evidence.** Inspect records, bytes, pool occupancy, commits and failures. Crash at the scheduled write completion prevents that commit. Restart retains earlier writes.

## Message queue

- **Inputs.** publish(body) returns job ID after durable append. take() leases the oldest visible job or returns empty. ack(token) removes the matching leased job at commit. Defaults are 1,000 jobs and 30 s visibility. Reject publish when full. Workers poll via Compute timers.
- **State and recovery.** Durable jobs retain insertion sequence and attempt count. Each delivery increments attempts and issues a fresh token. Expiry or restart makes unacknowledged jobs visible in original order. Stale acknowledgements return invalid_lease. No fixed retry ceiling. Consumers must tolerate duplicates.
- **Evidence.** Expose visible and leased counts, age, attempts, redeliveries and acknowledgements. A failed worker leaves its lease until expiry. A failed queue invalidates leases immediately on restart.

## Link

The [link contract](../06-networking/README.md) owns configuration, direction, contention and recovery. Inspect per-direction queued bytes, throughput, in-flight IDs, drops by reason and enabled status. No hooks or durable state.
