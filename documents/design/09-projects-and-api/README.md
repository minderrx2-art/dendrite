# Proposed external contracts v1

## Project bundle

A project directory holds project.yaml, optional programs/<service>.go and layout.json containing a positions map keyed by service name with x and y coordinates. Layout is optional and never affects execution. The following is the complete minimal saved pair.

```yaml
version: 1
run: {mode: fixed, duration: 10ms, seed: 42, speed: 1}
entities:
  - {id: A, type: compute}
  - {id: B, type: compute}
links:
  - {id: ab, from: A, to: B, latency: 1ms}
workloads:
  - {at: 0ms, from: A, to: B, op: echo, payload: {text: hello}}
scenario: []
assertions:
  - {entity: B, at: 4ms, property: status, expected: running}
```

The editor inserts the visible startup workload when connecting exactly two plain Compute nodes without code or workloads. An empty saved workloads list stays empty. CLI and server execute only the resolved definition.

Use case-sensitive ASCII names beginning with a letter followed by letters, digits, underscore or hyphen, up to 64 characters. Unique entity and link IDs. Entity types are client, compute, load_balancer, cache, database and queue. Optional config follows registry schemas. initial_data seeds records, entries or jobs. program references a relative source file. Use explicit duration units, integer byte counts, rates per second and probabilities in [0,1]. Reject unknown versions, fields, duplicate keys, path escapes and invalid references. No implicit migrations. Validate after loading dependencies and before running. Preserve the last valid save on failure.

### Extended rows

```yaml
workloads:
  - from: client
    to: lb
    at: 0s
    op: get-user
    payload: {key: "user:42"}
    steps: [{at: 0s, rate: 100}, {at: 20s, rate: 300}, {at: 30s, rate: 100}]
scenario:
  - {at: 30s, action: crash, entity: db}
  - {at: 45s, action: restart, entity: db}
assertions:
  - {entity: client, metric: success_rate, from: 50s, to: 70s, operator: ">=", value: 0.99, min_samples: 100}
```

See [workload modes](../04-simulation-engine/load.md) for burst and concurrency rows, which are mutually exclusive with steps. Group counts are positive integers. Steps use offsets relative to workload start. A step with end_rate and duration ramps linearly. Optional repeat_every repeats a row or profile. Other scenario actions include disconnect, reconnect, set_latency, set_loss, set_capacity, partition, heal, disk_offline and disk_online. Use link, entity or groups as appropriate and value for a changed setting. A partition names two disjoint groups. Heal clears that partition only. Reject conflicting overlapping partitions. Assertions use comparison operators or point equality.

## HTTP interface outline

All routes below use /api/v1. JSON commands are local-session scoped. The draft bundle includes definition, sources and layout. A revision identifies the saved bundle. Validation and execution accept unsaved drafts. Start freezes its own copy and revalidates it.

| Method and path | Input | Success |
|---|---|---|
| GET /catalog | — | Entity schemas, operations, limits and hook metadata |
| GET /projects | — | Workspace project names and revisions |
| GET /projects/{name} | — | Bundle and revision |
| PUT /projects/{name} | Bundle and previous revision or null for create | Saved revision |
| POST /validate | Bundle | Diagnostics and resolved defaults |
| POST /runs | Bundle | 202 with run ID in preparing |
| GET /runs/{id} | — | Lifecycle, frozen revision, time, pace, counters and last sequence |
| POST /runs/{id}/controls | action pause, resume, speed or stop, plus value for speed | Applied state at boundary. Stop during preparation cancels |
| GET /runs/{id}/entities/{entity} | Optional cursor | Paged state with snapshot time |
| GET /runs/{id}/traces/{trace} | — | Retained messages, payloads and gaps |
| GET /runs/{id}/results | — | Assertions, counts and incomplete work |
| GET /runs/{id}/events | WebSocket upgrade and after sequence | Ordered observation batches |

Diagnostics carry code, message, field path, optional file, line, column and entity. Use 400 for malformed input, 403 for denied access, 404 for unknown resources, 409 for revision or lifecycle conflict, 422 for invalid designs and 500 for internal faults. Preparation failures arrive as run diagnostics before virtual execution. A second start during an active run conflicts.

```json
{"run":"r1","first":17,"last":17,"events":[{"seq":17,"time_ns":3000000,"kind":"delivered","entity":"A","message":"m2","trace":"t1"}]}
```

Subscribe after the snapshot sequence. Ignore repeated sequences. On a missing range request retained events after the last seen sequence. If unavailable show a gap and refresh the snapshot. No commands over the observation channel.

## CLI

| Invocation | Result |
|---|---|
| dendrite validate DIR | Validate project and compile snippets |
| dendrite run DIR | Run the configured mode, interrupt to stop |
| dendrite test DIR --json | Require finite duration, run unpaced, emit status, assertion results, observed values and sample counts |

Exit 0 for success, 1 for assertion failure, 2 for usage, validation or compilation failure, 3 for infrastructure failure and 130 for interruption. Send diagnostics to stderr. A manual stop marks unresolved windows incomplete. Never report an interrupted test as passed.
