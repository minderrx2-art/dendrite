# Programmable Distributed Systems Sandbox

> An executable infrastructure laboratory for engineers and distributed systems learners. Build a network of stateful services, customise selected behaviours with sandboxed Go, run workloads and failure scenarios, and inspect the actual messages, logs, state and metrics produced by the system.

**Status:** Architecture and product specification — not an implemented application. All SDK names, hook signatures, configuration formats and UI illustrations are proposed designs unless explicitly described as requirements.

![Conceptual hybrid workspace: infrastructure canvas, entity editor, terminal, timeline and metrics](assets/workspace.png)

*Illustrative UI concept, not a screenshot of an existing implementation.*

## Contents

- [Vision and scope](#vision-and-scope)
- [Architecture](#architecture)
- [Foundational entities](#foundational-entities)
- [Entity programming model](#entity-programming-model)
- [Virtual networking and messages](#virtual-networking-and-messages)
- [Simulation engine and resources](#simulation-engine-and-resources)
- [Workloads, failures and testing](#workloads-failures-and-testing)
- [Observability and workspace](#observability-and-workspace)
- [Sandboxing and execution](#sandboxing-and-execution)
- [Project structure and implementation roadmap](#project-structure-and-implementation-roadmap)
- [Acceptance criteria and open decisions](#acceptance-criteria-and-open-decisions)

## Vision and scope

This is **not a flow diagram with animated arrows and fabricated numbers**. An entity is an independently stateful simulated service with a mailbox, meaningful behaviour, lifecycle and logs. Messages contain actual payloads. A cache stores values, a database reads and writes records, a queue buffers jobs, and a load balancer routes actual requests. User-written code can change what happens next. The frontend is a view of a running backend simulation, not the simulation itself.

A typical experiment: create a client, load balancer, application nodes, cache and database; implement a routing or retry hook; configure traffic spikes and a database outage; run the experiment; inspect which requests succeeded, why they failed, and how bottlenecks developed.

### Agreed product decisions

| Area | Decision |
| --- | --- |
| Audience | Engineers experimenting with architectures; also distributed systems learners |
| Stack | Go backend, TypeScript frontend |
| Entities | Predefined generic infrastructure types; no user-defined entity types initially |
| Programming | Simple Go SDK, entity-specific event/decision hooks, one fixed source snippet per programmable entity per run |
| Built-in behaviour | Preserved by default; typed configuration, state and operations exposed to hooks |
| Networking | Bidirectional links; connectivity enforced; service-name addressing; object payloads |
| Execution | Continuous runs supported; scheduled workloads and failure scenarios; exact deterministic replay not required |
| Resources | Configurable simulated capacity and processing costs that affect execution |
| State | Both volatile and persistent state, with meaningful crash/restart semantics |
| Runtime interaction | Observe and inspect only; no code edits, manual messages, topology changes or payload modifications mid-run |
| Testing | Automated simulation assertions and scenarios |
| Workspace | Hybrid canvas, code, terminals, timeline and metrics |
| Scale | Target 25 entities, with 50 entities supported as an initial design goal |
| Deployment | Local application first; possible public web deployment later |

**Out of scope initially:** hot reload, arbitrary custom entity types, virtual IP/port stacks, user-programmed infrastructure provisioning, nested systems, shared editing/collaboration, historical run persistence, run comparison, reusable code-template library, exact replay or rewind, full operating systems, and product-specific emulation. The goal is useful behavioural simulation, not prediction of real production performance.

## Architecture

The Go engine owns all authoritative state. It manages scheduling, virtual time, networking, resources, entity lifecycle and observability. Built-in entities and sandboxed hooks use the same runtime interfaces. The TypeScript application sends design-time configuration and execution-control commands and subscribes to telemetry.

```mermaid
flowchart TB
    UI[TypeScript workspace: canvas, code, inspector, timeline]
    API[Go API / WebSocket telemetry]
    RUN[Run controller: validate, compile, start, stop]
    K[Discrete-event simulation kernel]
    S[Event queue and virtual clock]
    N[Virtual network and links]
    R[Resource and failure models]
    E[Entity registry and lifecycle]
    A[Native Go infrastructure primitives]
    W[Sandboxed Go hooks via wazero]
    O[Log, message, trace and metrics bus]
    UI <-->|Design and observation| API
    API --> RUN --> K
    K --> S & N & R & E
    E --> A & W
    A & W -->|SDK actions| K
    K --> O --> API
```

### Proposed stack

| Layer | Technology |
| --- | --- |
| Simulation and entity models | Go; standard library, `container/heap` for scheduled events |
| User hook execution | Go compiled to WebAssembly; wazero runtime |
| Frontend | React + TypeScript |
| Canvas | React Flow |
| Code editor | Monaco; generated SDK completions initially, optional gopls integration |
| Log viewer | xterm.js or a read-only virtualised log viewer |
| API | HTTP for configuration/control; WebSockets for batched live telemetry |
| Project files | JSON or YAML definitions plus Go snippets; local filesystem persistence for designs |

These libraries are proposed implementation choices, not prerequisites for the product design. Keep the engine runnable from a headless CLI; do not require the frontend, a real database, a broker or a container cluster to run a simulation.

### Common runtime contract

```go
// Illustrative host-side interfaces. Not the public guest SDK.
type Entity interface {
    ID() string
    Type() string
    OnEvent(ctx RuntimeContext, event Event) error
}

type Event struct {
    At       time.Duration // virtual time
    Sequence uint64
    Target   string
    Kind     EventKind
    Message  *Message
}

type EntityFactory func(cfg EntityConfig) (Entity, error)
```

Use an entity registry rather than a switch statement in the simulation kernel. Each built-in type has an implementation and a metadata definition describing its configuration schema, inspectable state, hook signatures, supported operations and default snippets. The frontend can use this metadata to generate the entity palette, configuration forms and programming assistance.

Every entity has a unique service name, mailbox, lifecycle status, configuration, runtime state, resource accounting, stdout/stderr and metrics. Entities do not directly read one another's state. A controlled engine interface mediates messages and effects.

## Foundational entities

Prefer a small, composable standard library to a large collection of provider-specific components. A VM represents an abstract compute service, not a real virtual machine.

| Category | Entity | Meaningful behaviour and configuration |
| --- | --- | --- |
| Compute | Client / traffic generator | Produces requests and payloads at configured rates; records outcomes |
| Compute | Compute node / VM | Executes application hooks; CPU, memory, concurrency and queues |
| Compute | Scheduler | Generates periodic and scheduled triggers |
| Network | Load balancer | Routes requests; health, backend selection, connection limits |
| Network | API gateway | Request routing, filtering, rate limiting and timeouts |
| Network | DNS / service discovery | Resolves names and tracks available service instances |
| Network | Network link | Bidirectional connectivity, latency, jitter, bandwidth, loss; an edge primitive rather than executable service |
| Storage | Database | Actual records and read/write/delete operations; connections, latency and capacity |
| Storage | Cache | Actual key-value data, TTL expiration, eviction and hits/misses |
| Storage | Object storage | Actual objects and metadata; capacity and throughput |
| Messaging | Message queue | Actual pending jobs, acknowledgements, retries, visibility timeout and backpressure |
| Messaging | Pub/Sub | Topics, subscribers and fan-out of actual messages |
| Messaging | Event stream | Append-only records, consumer offsets, partitions and retention |
| Coordination | Coordination service | Locks, leases and shared configuration |

An autoscaler was discussed earlier, but dynamic infrastructure creation is currently excluded. Defer it unless a future version explicitly supports engine-managed replica changes. Scheduler and service discovery can be modelled as built-in primitives without exposing an unrestricted control plane.

**First release:** client, compute node, load balancer, cache, database, message queue and network links. Expand the library after these interoperate reliably. Replication, sharding, circuit breaking, retries, health checks, rate limiting and backpressure are reusable capabilities, not necessarily standalone entities. Optional Redis-like, Kafka-like or S3-like presets may model selected behaviours later; they are not implementations of those products.

## Entity programming model

### Typed, predefined hooks

Users edit a small Go snippet for a selected programmable entity, not a full operating-system process or an arbitrary new service type. A load balancer's editor should prepopulate or suggest its available functions and expose its typed configuration, state, inbound and outbound connections and supported operations. Built-in functionality works even without any code.

Prefer an explicit entity parameter rather than burying entity-specific behaviour inside a generic context:

```go
// Proposed guest SDK: loadbalancer.go
package guest

import (
    "fmt"
    "sandbox/sdk"
)

func OnMessage(ctx sdk.Context, entity sdk.LoadBalancer, msg sdk.Message) {
    fmt.Printf("received %s from %s\n", msg.ID, msg.From)
    fmt.Println("configured strategy:", entity.Config.Strategy)
    fmt.Println("upstream:", entity.Inbound)
    fmt.Println("downstream:", entity.Outbound)
    // The built-in balancer still routes this request.
}

func OnError(ctx sdk.Context, entity sdk.LoadBalancer, event sdk.ErrorEvent) {
    fmt.Printf("backend %s failed: %s\n", event.Target, event.Reason)
}
```

`ctx` exposes generic runtime actions; `entity` exposes the current entity's typed data and permitted operations; the final argument describes the event. Inbound and outbound are arrays because an entity can have multiple neighbours in either orientation. Configuration and connection lists are read-only snapshots during a run. Runtime state can be changed through controlled SDK operations, not shared pointers into host memory.

### Preserve default behaviour; customise decisions explicitly

Define hook contracts carefully so that an observational `OnMessage` does not accidentally run a second forwarding operation. A decision hook can choose a different backend while the built-in load balancer retains forwarding, accounting and timeout handling.

```go
// Called by the built-in load balancer when it needs a routing decision.
func SelectBackend(
    ctx sdk.Context,
    entity sdk.LoadBalancer,
    msg sdk.Message,
) (string, bool) {
    for _, backend := range entity.Outbound {
        if backend.Healthy && backend.Load < 0.8 {
            return backend.Name, true
        }
    }
    return "", false // request the configured default policy
}
```

Proposed semantics: `OnMessage` is a notification hook; `SelectBackend` is an optional decision hook. Returning `false` delegates to the default strategy. The host validates any custom selection. For custom error handling, `ctx.Send` can explicitly send a retry to another connected service, but the error/retry contract must ensure there is only one owner of retry behaviour. Define event timing, side effects, error handling and fallback rules per hook before implementation.

| Entity | Proposed hooks |
| --- | --- |
| Compute | `OnStart`, `OnMessage`, `OnResponse`, `OnTimer`, `OnError`, `OnShutdown` |
| Load balancer | `OnMessage`, `SelectBackend`, `OnError`, `OnHealthCheck` |
| Traffic generator | Optional `OnTick`, `OnResponse`, `OnError` |
| API gateway | Optional request, response and decision hooks |
| Database, cache, queue, pub/sub, storage | Native configurable behaviour initially; no requirement for guest code |

The exact programmable subset beyond compute and load balancer remains a design choice. Do not require custom Go for ordinary infrastructure operation.

### Example entity definition

```go
// Host-side metadata, shared with the frontend as JSON.
type EntityDefinition struct {
    Type         string
    Name         string
    Description  string
    ConfigSchema json.RawMessage
    StateSchema  json.RawMessage
    Programmable bool
    Hooks        []HookDefinition
    Operations   []OperationDefinition
}

type HookDefinition struct {
    Name        string
    Signature   string
    Description string
    DefaultCode string
}
```

Generate or maintain typed SDK definitions, event stubs, completion metadata and documentation together. Validate hook names and signatures at build time. Full Go semantic completion is optional; a generated completion provider for known SDK types is sufficient for the first version.

### Guest SDK

```go
// Proposed subset, not an existing package.
type Context interface {
    ID() string
    Now() time.Duration
    Send(to string, value any) (MessageID, error)
    Reply(to Message, value any) (MessageID, error)
    SetTimer(name string, delay time.Duration) error
    CancelTimer(name string) error
    Random() float64
    Memory() Store
    Disk() Store
    Cache(name string) CacheClient
    Database(name string) DatabaseClient
    Queue(name string) QueueClient
}
```

`Send` returning successfully means an action was accepted, not that it was delivered. Later failures produce appropriate error events or request timeouts. Typed helpers such as `ctx.Cache("cache").Get(key)` and `ctx.Queue("jobs").Publish(job)` generate messages through the same network; they never access another entity's underlying map or bypass links. Operations that expect replies return correlation IDs and deliver an `OnResponse` event later.

Keep guest handlers event-driven and bounded. No requirement for blocking RPC, arbitrary long-lived Go processes or a virtual shell. Programs can use normal functions, conditionals, loops, structs and supported imports, subject to compilation and sandbox policy. A run compiles its snippets before execution and never hot-reloads them.

## Virtual networking and messages

A canvas link is real simulated connectivity. A link is logically oriented for the `Inbound`/`Outbound` lists but allows messages in both directions. Service names are unique addresses. IP addresses, ports and real sockets are not required.

**Proposed initial rule:** send only to directly connected neighbours; intermediate application entities explicitly forward messages. This avoids silently bypassing a load balancer or gateway. A later network routing model is possible, but not required.

```mermaid
flowchart LR
    C1[Client A] <--> L[Load balancer]
    C2[Client B] <--> L
    L <--> A1[Compute A]
    L <--> A2[Compute B]
    A1 <--> K[Cache]
    A2 <--> K
    A1 <--> D[Database]
    A2 <--> D
    A2 <--> Q[Message queue]
    Q <--> W[Worker]
```

```go
type Message struct {
    ID            string
    From          string
    To            string
    Type          string
    Payload       json.RawMessage
    CorrelationID string
    TraceID       string
    ParentID      string
}
```

The SDK serialises supported Go objects to JSON (proposed initial encoding), checks message size and destination, and passes copies of data to the host. Sender identity and transport metadata are assigned or validated by the engine. No entity shares another entity's guest memory.

```go
type Order struct {
    ID     string `json:"id"`
    UserID string `json:"user_id"`
    Items  []string `json:"items"`
}

func OnMessage(ctx sdk.Context, entity sdk.Compute, msg sdk.Message) {
    order := Order{ID: "order-42", UserID: "user-7", Items: []string{"book"}}
    if _, err := ctx.Send("order-queue", order); err != nil {
        fmt.Println("send rejected:", err)
        return
    }
    fmt.Println("order submitted:", order.ID)
}
```

The network models configured latency, jitter, bandwidth, packet loss, link failures and partitions. Message duplication/reordering can be configurable later. Each send creates a tracked lifecycle: accepted, scheduled, in flight, delivered, dropped or rejected. The frontend displays real lifecycle events and actual payloads, not invented traffic.

![Example message trace showing a real cache miss, database read and client response](assets/message-trace.png)

*Example of the data and timing an executed cache-aside trace could produce; values are illustrative.*

```mermaid
sequenceDiagram
    participant C as Client
    participant L as Load balancer
    participant A as Compute
    participant K as Cache
    participant D as Database
    C->>L: Request user:42
    L->>A: Forward request
    A->>K: Get user:42
    K-->>A: Miss
    A->>D: Read user:42
    D-->>A: Alice
    A->>K: Set user:42 = Alice
    A-->>L: Response Alice
    L-->>C: Response Alice
```

The cache checks its actual state. The database returns its stored record. Application hooks decide what to do with a hit, miss or error. If the database is unavailable and a cached value exists, the request may still succeed. That result must emerge from executed logic, not an engine-level rule specific to this architecture.

## Simulation engine and resources

### Discrete-event execution

Use a priority queue of events scheduled in virtual time. For example, a message sent at 100 ms over a link with 50 ms of latency becomes eligible for delivery at 150 ms. The engine advances virtual time to the next event, rather than sleeping for every network delay.

```text
while run is active:
    event = pop earliest scheduled event
    advance virtual clock to event.time
    validate target lifecycle and resource availability
    execute native behaviour and relevant sandboxed hooks
    apply accepted actions (messages, timers, state operations)
    schedule resulting events and publish telemetry
```

A single authoritative scheduler is a useful initial implementation even though exact deterministic execution is not required. It simplifies resource accounting, lifecycle handling and inspection. Use a sequence number for same-time events where practical; do not rely on uncontrolled host scheduling as a simulation model. Native worker goroutines may be used for compilation, telemetry and other non-authoritative tasks.

Support continuous runs until stopped, with optional fixed-duration and assertion-based runs. Continuous mode should be paced to an observable wall-clock rate by default, with optional speed control. A workload-free run may wait for the next scheduled event without busy-spinning. Define cancellation, bounded queues and a protection against infinite zero-delay event chains.

### Simulated resources versus execution limits

These are separate concepts:

| Simulated infrastructure | Real host safety limits |
| --- | --- |
| CPU cores and CPU time per operation | Guest execution deadline and cancellation |
| Memory capacity and per-request allocations | WASM linear memory limit |
| Disk capacity and I/O throughput | Host storage quota |
| Link bandwidth and message size | Maximum host allocation and serialization size |
| Request queues and connection pools | Event queue, log and message budgets |

**Recommended resource model:** start with configurable per-operation costs and capacity pools; later allow user hooks to declare additional virtual work explicitly. Do not infer simulated performance from the host's wall-clock Go or WASM execution time.

For example, four simulated CPU cores and 20 ms of exclusive CPU time per request imply an ideal CPU-only capacity of 200 requests per second. At 300 requests per second, a bounded queue fills at approximately 100 requests per second while those assumptions hold. Once full, the entity applies its configured overload policy (reject, drop, backpressure or timeout). Real application throughput may be lower because of network or storage bottlenecks.

```go
// Potential later API; no host sleep and no blocking RPC.
func OnMessage(ctx sdk.Context, entity sdk.Compute, msg sdk.Message) {
    // Proposed additional simulated CPU cost, applied before outbound effects.
    ctx.ConsumeCPU(20 * time.Millisecond)
    result := map[string]any{"status": "ok"}
    if _, err := ctx.Reply(msg, result); err != nil {
        fmt.Println("reply rejected:", err)
    }
}
```

For an explicit CPU API, define whether costs are additive or replace defaults, and when effects become visible. A simple implementation buffers outbound actions until the simulated work completes; resource costs must affect scheduling, not merely a displayed metric. For the first release, fixed operation costs may be enough.

Model memory and storage through observable allocated/queued bytes, stored payload size, connection count and explicit resource costs, not by claiming to know the true RAM consumption of a hypothetical production service. Reuse resource pools, mailboxes, bounded FIFO queues, TTL timers, key-value stores, routing policies, retry policies and subscription registries across entity types.

### Persistent and volatile state

| Event | Volatile state | Persistent state |
| --- | --- | --- |
| Normal execution | Available | Available |
| Crash | Discarded | Committed data retained |
| Restart | Reinitialised | Restored |
| Simulated disk failure | Depends on entity policy | May be lost or unavailable |
| New run | Reset | Restored from the project's configured initial data |

A persistent store is simulated persistence across entity restarts within a run. It does not require saving completed runs to disk. For a programmable entity, expose controlled memory and disk stores. Restart should replace the guest instance and discard guest globals and in-flight execution; the engine owns any persistent data that must survive. Define what happens to mailboxes, in-flight requests and timers on crash per entity contract.

## Workloads, failures and testing

### Scenario-driven execution

Design the experiment before starting. Freeze topology, initial configuration, code and scenario definitions when the run begins. Only the engine, built-in entity behaviour, scheduled scenario events and authorised guest actions can change runtime state. The user cannot manually inject messages, modify a payload, edit code, provision infrastructure or crash a service mid-run. Observation remains available.

Workload profiles should include baseline traffic, step changes, bursts, ramps, periodic patterns and optional seeded randomness. Failure scenarios should include scheduled crashes/restarts, link disconnections, partitions, latency changes, loss, reduced resource capacity and storage failures. An event can be one-off or recurring for continuous experiments.

```yaml
# Proposed format. This is illustrative, not a supported config file yet.
run:
  mode: continuous
  speed: 1
  seed: 42  # optional controlled randomness, not an exact replay guarantee

workloads:
  - entity: client
    requests_per_second: 100
    message:
      type: get-user
      key: user:42
    pattern:
      repeat_every: 60s
      steps:
        - {at: 0s, rate: 100}
        - {at: 20s, rate: 400}
        - {at: 30s, rate: 800}
        - {at: 40s, rate: 400}
        - {at: 50s, rate: 100}

scenario:
  - {at: 30s, action: crash, entity: database}
  - {at: 45s, action: restart, entity: database}
  - at: 70s
    action: set_link_loss
    link: app-cache
    loss: 0.15
  - at: 85s
    action: set_link_loss
    link: app-cache
    loss: 0
```

Scenario-driven changes are an intentional exception to immutable *design* configuration: they are predeclared and executed by the engine, not entered interactively during a run. Program hooks may mutate their own permitted application state, not the infrastructure topology.

### Automated tests

Tests should use the same engine as the graphical workspace and run headlessly. Start with declarative assertions over observed results and invariants; a Go testing DSL could follow. Since exact determinism is not a requirement, prefer tolerance bands, time windows and invariant checks to exact global message sequences.

```yaml
# A finite test can reuse the same project and scenario.
run:
  mode: fixed_duration
  duration: 90s
assertions:
  - metric: client.success_rate
    window: {from: 50s, to: 70s}
    operator: ">="
    value: 0.99
  - metric: client.p99_latency_ms
    window: {from: 50s, to: 70s}
    operator: "<="
    value: 200
  - entity: database
    at: 90s
    property: status
    expected: running
```

The numerical thresholds above are examples, not promised outcomes. Define metric denominators, treatment of timed-out and unfinished requests, window boundaries and minimum sample counts. Useful invariants include no direct delivery across unconnected nodes, no successful acknowledgement for an uncommitted write, correct queue redelivery behaviour and recovery after a scheduled restart. Support pass/fail output and nonzero CLI exit status for failed tests.

## Observability and workspace

Observability is a core feature, not an optional dashboard. Double-click an entity to open its inspector. Every entity, including nonprogrammable infrastructure, has separate logs and meaningful state. The UI should combine a canvas, code editor, terminals, timeline, metrics and scenario editor in a flexible workspace.

| Inspector view | Contents |
| --- | --- |
| Overview | Name, type, lifecycle status, simulated uptime and resource usage |
| Code | Entity-specific Go hooks, SDK autocomplete and build diagnostics; read-only during runs |
| Terminal | Actual per-entity stdout and stderr, filterable and read-only |
| Configuration | Typed resource/behaviour properties; editable only in design mode |
| State | Exposed application data, cache entries/TTLs, database records, queues, backend health, etc. |
| Network | Actual incoming/outgoing messages, payloads, delivery outcomes and link statistics |
| Metrics | Throughput, latency, errors, queue depth, connection counts and resource utilisation |
| Events | Timers, lifecycle transitions, scenario events and execution errors |

### stdout and stderr

Guest code should be able to use familiar Go logging:

```go
fmt.Println("cache miss: user:42")
log.Println("database request failed")
```

For a compatible WASI guest, wazero can direct output streams to distinct host writers for each instance. Built-in entities should emit logs through the same central logging system, rather than write to a shared terminal.

```go
// Illustrative host integration. stdoutWriter and stderrWriter implement io.Writer.
config := wazero.NewModuleConfig().
    WithName(entityID).
    WithStdout(stdoutWriter).
    WithStderr(stderrWriter)
```

```go
type LogEntry struct {
    EntityID string
    SimTime  time.Duration
    Sequence uint64
    Stream   string // stdout, stderr or system
    Message  string
    TraceID  string // optional when associated with an event
}
```

The writer must handle partial writes and line splitting, use bounded buffers and preserve entity attribution. Stamp each entry with the engine's virtual time. Configure or document the guest logger's own timestamp behaviour separately; do not assume a Go `log.Println` prefix is virtual time by default. Capture panics, hook errors, execution deadlines and memory-limit failures as entity-specific runtime events.

Stream batched logs over WebSockets. A noisy guest must not block the engine or grow host memory indefinitely. Truncate or sample according to explicit limits and expose dropped-log counters. Use a read-only log viewer: the product does not need an interactive shell.

### Messages, traces and metrics

Capture message ID, source, destination, parent/correlation/trace IDs, virtual timestamps, payload and delivery outcome as the network processes each message. Automatically correlate events where possible; preserve correlation metadata in SDK replies and forwarding. Record processing and queue-wait durations for actual scheduled operations. Do not infer a perfect end-to-end trace for arbitrary application actions that lack a causal relationship.

Users can select in-flight or recently delivered messages and inspect payloads, but not modify or drop them interactively. Display rolling latency distributions, throughput, failures and resource counters derived from execution. Use virtual-time windows. Limit retained messages and telemetry for continuous runs; if a record has been evicted, surface that clearly rather than fabricating history.

Arbitrary guest variables are not automatically inspectable. Expose state through SDK stores or an explicitly defined inspection schema, and publish snapshots at safe event boundaries.

### Design mode and execution mode

| Design mode | Execution mode |
| --- | --- |
| Add, remove and connect entities | Observe topology and real message movement |
| Edit and validate Go snippets | View read-only code and logs |
| Configure resources, workloads and failure schedules | Observe scheduled changes and resource utilisation |
| Define assertions and initial data | Inspect assertion results, state and traces |

A start/stop control is necessary for continuous runs. Pause, step and speed adjustment are proposed execution controls only; they do not permit editing a running system. Confirm whether pause/step should be exposed in the initial release. Persist the project definition, not completed telemetry runs. In-memory run results can remain inspectable until reset or until retention limits expire.

## Sandboxing and execution

Treat guest source, compiled modules, messages and logs as untrusted. Running arbitrary native Go in the simulator process is not a security boundary. WASM is the proposed isolation foundation, not a complete security solution by itself.

```mermaid
flowchart LR
    SRC[Entity Go snippet] --> VAL[Validate hooks and imports]
    VAL --> COMP[Isolated Go build worker]
    COMP --> WASM[Compiled WASM module]
    WASM --> MOD[Per-entity wazero instance]
    MOD --> SDK[Restricted host imports]
    SDK --> ENG[Simulation engine]
    MOD --> OUT[Bounded stdout and stderr]
    ENG --> MOD
```

The host should generate a wrapper around the user's snippet that imports the approved SDK and dispatches the supported hooks. Choose and test a Go/WASM ABI early: event payloads enter the guest through a controlled interface, and actions/state operations return through validated host calls or an action buffer. Standard Go WASI modules and TinyGo have different trade-offs; verify hook invocation, stdout capture, module lifetime and restart behaviour in a small spike before committing. The code editor should report compiler diagnostics before starting the run.

Key controls:

- Isolate compilation in a restricted process or worker; enforce build time, source size and output limits, approved imports/dependencies and a controlled toolchain. No arbitrary network downloads or host credentials.
- Use one guest instance per programmable entity, with independent memory and per-instance stdout/stderr. Reuse compiled modules if safe, but never share mutable guest state.
- Expose only approved host capabilities. No ambient filesystem, real network, process execution or host environment access. Restrict WASI imports to required capabilities.
- Enforce actual execution deadlines and memory limits. Treat timed-out or trapped instances as failed; define restart policy. A host deadline is a safety limit, not a simulated CPU cost.
- Validate all guest pointers, lengths, payloads, destinations, operation types, timer requests and state mutations. Bound message size/rate, outstanding requests, queued events, logs and guest-owned storage.
- Restrict real clock/random access where practical and expose simulation-aware SDK alternatives. Exact replay is not promised.
- Avoid blocking host callbacks waiting for other simulated services. Typed SDK request methods schedule messages and return correlation IDs; responses arrive in later events.
- Separate simulated entity failures from host failures; one bad hook should not bring down the entire engine.

Start local, but keep the trust boundary explicit. Before public hosting, revisit process isolation, per-user quotas, authentication, tenant isolation, network egress policy and compiler security. A local prototype is not automatically safe for multi-tenant public execution.

## Project structure and implementation roadmap

### Suggested repository layout

```text
sandbox/
├── cmd/
│   ├── sandbox/             # headless CLI
│   └── server/              # local API and frontend hosting
├── internal/
│   ├── engine/              # event heap, clock, run controller, lifecycle
│   ├── entity/              # registry, metadata, native entity implementations
│   │   ├── client/
│   │   ├── compute/
│   │   ├── loadbalancer/
│   │   ├── cache/
│   │   ├── database/
│   │   └── queue/
│   ├── network/             # links, delivery, addressing, message lifecycle
│   ├── runtime/             # compiler worker, WASM ABI, guest instances
│   ├── primitives/          # resource pools, mailboxes, stores, timers
│   ├── scenario/            # workloads and scheduled failures
│   ├── assertions/          # automated checks
│   ├── observability/       # bounded logs, metrics, traces
│   ├── project/             # validation and design persistence
│   └── api/                 # HTTP and WebSocket interfaces
├── sdk/                     # public guest-facing Go contracts
├── frontend/                # React + TypeScript workspace
├── examples/                # small reproducible project definitions
└── README.md
```

### Example project definition

```yaml
# Illustrative design, loaded and validated before starting.
entities:
  - {id: client, type: client, rate: 100}
  - {id: lb, type: load_balancer, strategy: round_robin}
  - id: app
    type: compute
    cpu_cores: 4
    memory_mb: 4096
    default_cpu_cost: 20ms
    queue_capacity: 1000
    program: app.go
  - {id: cache, type: cache, capacity: 10000, ttl: 60s}
  - id: database
    type: database
    read_latency: 5ms
    write_latency: 15ms
    initial_data:
      "user:42": {name: Alice}

links:
  - {id: client-lb, from: client, to: lb, latency: 2ms}
  - {id: lb-app, from: lb, to: app, latency: 1ms}
  - {id: app-cache, from: app, to: cache, latency: 1ms}
  - {id: app-db, from: app, to: database, latency: 3ms}
```

`from` and `to` describe orientation only; all links are bidirectional in this design. Keep topology, resource settings, initial data, source snippets and scenario definitions version-controllable. Store canvas layout separately from runtime semantics where practical.

### Implementation sequence

| Phase | Deliverable | Exit criteria |
| --- | --- | --- |
| 1. Kernel | Virtual clock, event heap, native entity registry, network links, mailboxes, CLI and per-entity logging | Three entities exchange actual payloads, respect connectivity and produce separate logs |
| 2. Guest runtime spike | Compile a typed Go hook to WASM, invoke it, capture output and enforce limits | Two independent guest instances send messages; an infinite loop is stopped without killing the engine |
| 3. Core entities | Client, load balancer, compute, cache, database, queue; typed operations and fixed resource costs | Cache-aside and async-job examples run headlessly with meaningful data and capacity limits |
| 4. Scenarios and assertions | Workload profiles, scheduled failures, persistent/volatile state, automated checks | Database outage and traffic spike produce observable, testable changes without manual intervention |
| 5. Workspace | React canvas, Monaco, inspector, live logs/messages and timeline | Build and run a 25-entity experiment from UI; inspect actual payloads and stdout |
| 6. Hardening and expansion | Rolling metrics, retention, profiling, 50-entity tests, pub/sub and other foundational models | Continuous runs remain bounded under documented workload limits; richer architectures are supported |

This order deliberately validates the simulation and sandbox boundary before investing heavily in the graphical interface. Native Go test entities let the simulation kernel progress without waiting for guest runtime integration. Entity count alone is not a performance target: also define message rate, payload sizes, hook cost, queue depths and run duration when benchmarking.

## Acceptance criteria and open decisions

### What a successful MVP must demonstrate

- Create and connect predefined infrastructure through the workspace, and save/load its project definition.
- Edit an individual entity's Go hooks with entity-specific signatures and autocomplete; compile and validate before execution.
- Send actual structured payloads between independently stateful entities over bidirectional links; reject a send to an unconnected service under the proposed neighbour rule.
- Run a workload continuously or for a test duration; inspect real messages and per-entity stdout/stderr without mutating the running system.
- Demonstrate actual database reads, cache hit/miss/TTL behaviour, load balancer forwarding and queue delivery/acknowledgement.
- Schedule load changes and failures, including a crash/restart that loses volatile state but retains committed persistent state.
- Derive throughput, latency, errors and queue utilisation from simulated events and resource constraints; a load spike must have a measurable effect when capacity is exceeded.
- Execute headless automated assertions and report pass/fail results.
- Contain bad guest code and bounded logging/message output without stopping unrelated entities.
- Support the initial 25-entity target, and validate 50-entity systems under explicitly documented workloads.

### Decisions to settle during implementation

| Open decision | Recommended starting point |
| --- | --- |
| Hook semantics and retry ownership | Explicit notification hooks versus decision hooks; default behaviours remain active unless an approved decision is supplied |
| Which extra entities are programmable | Start with compute and load balancer; add other hooks only when justified |
| Go/WASM integration and ABI | Small build-and-invoke spike with a restricted SDK, independent instance state and stdout capture |
| Resource cost API | Configured default costs first; add explicit CPU costs after scheduling semantics are proven |
| Network path semantics | Direct neighbours only initially; no implicit forwarding through application services |
| Object encoding and operation protocol | JSON objects and versioned typed operation envelopes; correlation IDs for replies |
| Continuous execution pacing and controls | Stop is essential; pause/step/speed are proposed observation controls, not runtime edits |
| Memory and telemetry retention | Explicit per-entity and per-run limits, rolling metrics, eviction indicators and bounded project data |
| Failure semantics | Define crash/restart, in-flight messages, timer cancellation, retries and durable commit behaviour for each entity |
| Public deployment | Deferred; require a separate security review before exposing guest compilation/execution to other users |

The most important product test is simple: if an engineer changes a Go hook, a stored value, a link characteristic or a predeclared failure scenario, the observed results must change because the services actually executed different logic or experienced different constraints — not because the frontend selected a different animation.
