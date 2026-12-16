# Network and message contract

Each unique service name is an address. One link per unordered pair, no self-links. Orientation supplies inbound and outbound lists. Both endpoints may send. A → B → C never grants A a direct path to C. The link is an edge without a mailbox.

```json
{"v":1,"id":"m2","kind":"reply","op":"echo","from":"B","to":"A","trace":"t1","parent":"m1","correlation":"m1","payload":{"text":"hello"}}
```

The host assigns unique run-local IDs and sender. A root request starts a trace with null parent and correlation. A child request keeps the trace and names its causal parent. A reply or error references its request in correlation. Forwarding creates a child call and retains a mapping back to the upstream request. Replies travel one link at a time. Independent timer activity starts a new trace unless the timer explicitly retains a request context.

## Delivery rules

1. Validate JSON object, operation, neighbour, size and quotas. Reject invalid actions synchronously without reserving network time. Accepted calls return an ID. Default timeout is 1 s from send commit.
2. Each direction has a FIFO serialiser. Start at max(send time, previous transmission end). Reserve ceil(encoded envelope bytes × 1 s / bandwidth in bytes/s). Unlimited bandwidth costs zero. Defaults are 1 ms latency, zero jitter, unlimited bandwidth and zero loss.
3. Add latency and seeded uniform jitter in ±configured range with a minimum propagation of 1 ns. Draw loss at send. Disabled links drop immediately. Disconnect invalidates in-flight and queued transmissions in both directions and clears reservations. Reconnection never resurrects packets.
4. At arrival record dropped for loss or unavailable destination, otherwise delivered. Record application admission separately. On rejected request admission, attempt one overload error over the reverse link. Never answer a reply or error with another error.
5. The first matching response processed before deadline settles the call. A dropped packet leaves the call pending until timeout. Record late, duplicate or orphaned responses without invoking a second callback. No transport retry.

Track accepted, scheduled, transmitting, propagating and delivered or dropped, with timestamps and reason. Rejected sends form a separate terminal outcome. A 1,000-byte envelope over 1,000,000 bytes/s plus 2 ms propagation arrives after 3 ms. A simultaneous equal packet in that direction arrives after 4 ms. Reverse traffic has its own reservation.
