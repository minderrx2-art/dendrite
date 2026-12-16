# Worked experiments

These are predicted observations for future tests. Use default costs, 1 ms links, zero loss, zero jitter and unlimited bandwidth unless specified. Trace by causal ID, independent of unrelated events.

For the controlled 5,000 request comparison see [E7](../04-simulation-engine/load.md).

## E1 — First message

Create the [minimal pair](../09-projects-and-api/README.md) in the UI. Check the workload row before running. Save, reload and run it headlessly as well.

| Virtual ms | Event | Evidence |
|---|---|---|
| 0 | A emits m1 | t1 starts, one pending request |
| 1 | B receives m1 | B occupies its slot |
| 2 | B completes and sends m2 | Same payload, parent and correlation m1 |
| 3 | A receives m2 | A occupies its slot |
| 4 | A resolves m1 | One success, latency 4 ms, no pending requests |

Both system logs show the exchange. No m3 occurs. Change propagation to 3 ms and expect 8 ms total. Remove the workload and reopen. No message should appear. Add an unconnected C and verify a send to C is rejected.

## E2 — Cache aside

Connect client → lb, lb → app1 and app2, both apps → cache and db. Seed db with user:42 = Alice. Use the [handler design](../07-programming/README.md) on both apps. Send at 0 and 40 ms with a 100 ms cache TTL. Wait for set acknowledgement. No overlap.

| Sequence | Cold request completion times in ms |
|---|---|
| Balancer forwards, app1 asks cache, cache reports miss | 2, 4, 6 |
| App1 reads db, db returns Alice, app1 sends set | 8, 14, 16 |
| Cache commits, app1 replies, balancer relays, client settles | 18, 20, 22, 24 |

Second request reaches app2, hits at 46 ms and settles at 52 ms. Inspect one database read, two successes, hit rate 0.5 and p99 of 24 ms over [0,60 ms). The cache expires at 118 ms. Another request at 120 ms reads db again. Make SelectBackend prefer app2 and verify the cold path changes service while preserving the value. Change initial data and verify the returned payload changes.

## E3 — Outage

Reuse E2 with requests at 0, 40, 120 and 300 ms. Crash db at 30 ms, restart at 250 ms. Set database child timeout to 50 ms. The warm hit succeeds. The expired lookup triggers a db read at 128 ms, dropped at 129 ms. Compute receives timeout at 178 ms and sends an error through lb. Recovery returns Alice at 324 ms. Expect three successes in four settlements by 350 ms. No manual action.

Separately commit a write, crash and restart db, then verify the written value. Repeat with crash exactly at commit and expect the prior value and no success acknowledgement. Crash an app with a timer, Memory and Disk. Only committed Disk survives. Start a new run to verify reset.

## E4 — Saturation

Client → native echo Compute, four cores and four concurrent slots, 20 ms operation cost, 100 waiting places. Use client capacity of four cores, 1 ms response cost and 5 s timeout. Offer 100/s for 2 s, 300/s for 4 s and 100/s until 10 s. Observe until 12 s. Expect stable baseline, near 200 successful requests/s during sustained saturation, full queue, overload errors and higher tail latency. Expect backlog to drain during recovery. Compare [0,2), [4,6) and [8,10) seconds. Double both slot limits and expect no sustained queue at 300/s.

## E5 — Lease recovery

Connect producer and worker separately to Queue. Publish job j1 once at zero. Worker takes at 10 ms. With 100 ms visibility the lease commits at 12 ms and expires at 112 ms. Crash worker at 20 ms before ack. Restart at 120 ms and take at 130 ms. Verify same job, new token and attempt two. Acknowledge with the old token first and expect invalid_lease. Acknowledge the new token before expiry. Verify one durable removal and an empty next take. Repeat with queue restart during the lease to check immediate visibility.

## E6 — Fault containment

Prepare a bad signature and then a forbidden import. Both must fail before virtual time advances and point at the original file. Separately run a looping handler, a memory-exhausting handler and a noisy logger alongside a healthy pair with an explicit workload. For the first two, expect an attributed fault, no staged writes committed and a completed healthy echo. For noise, expect bounded output and suppression counts. Stop during a callback and verify timely disposal without spurious simulated crashes.
