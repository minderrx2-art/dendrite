# Local trust model and proposed limits

Assume project files, source, compiler diagnostics, WASM bytes, guest actions and rendered output are untrusted. Protect the user's files, credentials, network, machine resources and other services. The local operator controls the workspace root and installed toolchain. This design has not been security-tested.

| Boundary | Proposed controls | Future negative test |
|---|---|---|
| Browser → service | Loopback only, allowlisted Host and same Origin, local session token for HTTP and WebSocket, no permissive CORS | Foreign origin cannot start a build or read results |
| Project → loader | Workspace-relative paths, reject symlinks and traversal, strict size and nesting checks, no external references | Escaping source path fails before open |
| Source → compiler | Separate unprivileged Linux process, private namespaces, no network, read-only pinned toolchain and SDK, empty environment except controlled build variables, disposable scratch, no home or host sockets | Missing isolation blocks guest builds while native experiments remain available |
| Module → host | Validate imports, pointer ranges and lengths, action types, ownership and budgets. Expose bounded output and required runtime calls only. No mounted files, ambient environment or sockets | Invalid guest output cannot change another service |
| Guest → scheduler | One instance per entity, scoped deadline per invocation, memory cap, staged writes and bounded sends | Loop terminates that instance and another entity completes |
| Output → browser | Render escaped text, strip terminal controls, truncate and count dropped output | Markup stays inert and flooding leaves controls responsive |

Use a trusted wrapper and approved imports including fmt, log, time, encoding/json and the SDK. Reject guest compiler directives, unsafe, cgo, external modules, explicit goroutine launches and user init functions. Pin dependencies offline. SDK time and randomness carry simulation semantics. Import filtering alone cannot provide isolation.

## Initial host budgets for trials

| Item | Proposed ceiling | Exhaustion |
|---|---|---|
| Project / source | 16 MiB bundle, 64 KiB per snippet | Reject before build |
| Build | One at a time, 30 s, 1 GiB RAM, 128 tasks, 512 MiB scratch, 16 MiB module | Terminate worker tree, discard output, report diagnostic |
| Guest | 64 MiB linear memory each, 1 GiB combined allocation budget, 100 ms wall time per callback | Refuse excess reservation or close offending instance |
| Effects | 64 KiB encoded envelope, 64 actions per callback, 16,384 pending calls per service, 65,536 across the run and 256 guest timers per service. Engine call deadlines use the event budget | Return explicit limit error |
| Guest stores | 4 MiB each for Memory and Disk, also subject to simulated capacity | Reject mutation without partial write |
| Run | 2 GiB process budget, separate event and observation limits | Stop with explicit resource failure before exhaustion |

Enforce build limits with Linux process and cgroup controls alongside [Bubblewrap's isolation policy](https://github.com/containers/bubblewrap#sandbox-security). Reserve a guest's full memory ceiling before instantiation. Reject oversized combinations in preparation. Run the compiler separately from execution. Bound aggregate stored payloads and staged copies against the run budget, including native data. Simulated capacities are independent of host safety limits.

## Evidence required before enabling guest code

Use a pinned [Go WASI reactor](https://go.dev/blog/wasmexport) and [wazero cancellation](https://pkg.go.dev/github.com/tetratelabs/wazero#RuntimeConfig). Verify repeated callbacks, isolated globals, partial stdout and stderr, host call rejection, deadline cancellation, memory exhaustion, instance replacement and cleanup. Measure cold and warm builds, baseline memory and callback overhead. Verify absent isolation fails closed. Record actual kernel, compiler, runtime versions and policy. Revisit D07 and D08 on any failure. No public deployment follows from local acceptance.
