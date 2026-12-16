# Guest programming model

One Go source file per programmable service. Editor shows package guest, approved imports, typed signatures, documented examples and generated completions. Empty code uses native behaviour. Validate names, signatures, imports and source positions before starting any service. Rebuild only changed source plus SDK and toolchain dependencies. A run freezes its compiled modules.

## Callback contract

Each function takes ctx sdk.Context and a read-only entity of type sdk.Compute or sdk.LoadBalancer followed by the argument below. Only SelectBackend returns a value.

| Entity | Hook | Final argument | Authority |
|---|---|---|---|
| Compute | OnStart | none | Initialise stores, schedule timers or send |
| Compute | OnMessage | sdk.Message | Own the request, reply now or retain its ID for later |
| Compute | OnResponse | sdk.Response | Resolve child result by correlation ID |
| Compute | OnError | sdk.ErrorEvent | Handle remote error or timeout once, optionally issue a new request |
| Compute | OnTimer | sdk.Timer | Run named scheduled work |
| Compute | OnShutdown | none | Log only on orderly termination, never on crash |
| Balancer | OnMessage | sdk.Message | Observe before selection, log only |
| Balancer | SelectBackend | sdk.Message | Return (string, bool), false delegates to default |
| Balancer | OnError | sdk.ErrorEvent | Observe after native resolution, log only |

Entity views include name, typed config and ordered neighbour snapshots. Backend views expose eligibility and active fraction. These are host-provided routing metadata. Hooks cannot inspect arbitrary neighbour state.

| Context operation | Contract |
|---|---|
| ID(), Now(), Random() | Service name, virtual duration, seeded draw in [0,1) |
| Send(to, op, object, options...) | Returns request ID or immediate error. No blocking wait |
| Reply(requestID, object), Fail(requestID, code) | Resolve an owned incoming request once, reject expired or foreign IDs |
| SetTimer(name, delay), CancelTimer(name) | Positive delay, replacing an existing name invalidates its previous event |
| Memory(), Disk() | Own Get, Put and Delete with copied JSON values. Reads see earlier staged writes |
| Cache(name), Database(name), Queue(name) | Typed methods matching the entity catalogue return child ID and error through the same network. Send and typed calls accept a positive Timeout override |

A missing response handler consumes the result and logs it. An unanswered request times out. Application retry policy belongs to Compute. Use a fresh ID, bounded attempt count and remaining upstream deadline. Reject unsupported effects even if a guest bypasses SDK checks.

## Example handler design

For a cache-aside request save the original ID and key against the returned cache lookup ID in Memory. On hit, reply and delete the mapping. On miss, replace the mapping with a database call. On a found result retain the value while awaiting cache set acknowledgement, then reply. Return not_found for absent data. In this example fail on any child error and clear pending mappings. For concurrent requests use child IDs, never a single global current request.

## Proposed host bridge

A generated wrapper exposes a dispatch function keyed by event kind. Initialise a WASI reactor once per instance. The guest requests input length and copies a bounded JSON event through checked host imports. Host operations return scoped IDs or errors immediately and stage effects in call order. Commit after normal return. On trap discard staged effects, retain diagnostic output and invalidate the instance. No nested guest invocation. The host owns all durable bytes. Validate repeated dispatch and cancellation before freezing this ABI. See [security trials](../10-security/README.md).
