# Architecture and dependency boundaries

One Go module, two entry points and one browser application. A CLI run is in-process and needs no server. The server serves the local UI and owns one run controller. Both use the same project loader, compiler policy and engine. See [technology decisions](../decisions/README.md) and [flows](../diagrams/README.md).

| Proposed package | Owns | Allowed calls |
|---|---|---|
| cmd/dendrite, cmd/server | CLI output, server setup and dependency wiring | Controller, project, concrete adapters |
| internal/project | YAML, source bundle, layout, validation and immutable revision | Registry metadata and filesystem adapter |
| internal/run | Validate, build, initialise, control, dispose | Project, runtime, engine, observation and assertion adapters |
| internal/model | Value types for time, event, effect, operation, error and snapshot | Standard library only |
| internal/engine | Clock, event heap, lifecycle generations, atomic effect application | Model, resources, network and injected handler, schedule and observer interfaces |
| internal/entity | Registry, factories and six native handlers | Model, primitives and injected guest invoker |
| internal/primitives | FIFO, expiry index, stores and routing policies | Model |
| internal/resources | Slot reservations and byte accounting | Model |
| internal/network | Neighbour lookup, directional availability and packet outcomes | Model |
| internal/runtime | Build worker, wrapper, instance lifecycle and host adapters | Model and isolated compiler boundary |
| internal/scenario | Lazy workload and failure events | Model |
| internal/assertions | Exact counters and checks for declared windows | Model and metric definitions |
| internal/observability | Bounded logs, traces, snapshots and metric aggregation | Model |
| internal/api | DTOs, session checks, command dispatch and streaming | Run controller, project and read-only observations |
| sdk | Guest-facing values and typed helpers | Approved Go subset and generated guest bridge |

The composition root registers factories by type. Each definition supplies config and state schemas, operations, capabilities and hook descriptions. The same definitions drive validation, palette, form controls, completion hints and documentation checks. The engine has no type switch for service behaviour.

**Boundary contracts.** A factory receives validated config and initial state. A handler receives an event, current entity view and scoped action interface. It returns staged effects or a fault. Only the scheduler commits. The network receives a send and returns delivery events or a rejection. Observers consume immutable records after each transition. No handler can inspect another service's store.

**Concurrency.** A single owner advances a run. Control commands enter at event boundaries. Compiler workers, HTTP requests and stream writers never touch mutable state. The engine updates assertions synchronously before bounded display buffers. A slow browser cannot delay virtual work. Stop cancels active guest calls and releases instances after final snapshots.

**Frontend.** Organise by projects, graph, inspector, editor, scenarios, run controls and telemetry. React Flow projects the editable graph. Zustand separates the draft, transient selection and immutable run views. A transport adapter reconciles streams with snapshots. Monaco consumes registry metadata. ECharts and virtualised rows read bounded selectors. Keep simulation calculations on the server.
