# System views

## Ownership and trust

```mermaid
flowchart LR
    Browser[React workspace] <-->|HTTP and WebSocket| API[Local API]
    CLI[CLI] --> Run[Run controller]
    API --> Run
    Run --> Project[Validated frozen project]
    Run --> Worker[Restricted build worker]
    Worker -->|WASM| Guest[Per-entity guest]
    Run --> Kernel[Virtual clock and heap]
    Kernel --> Entity[Native handler]
    Entity <-->|Bounded actions| Guest
    Entity -->|Staged effects| Kernel
    Kernel --> Network[Network and resource reservations]
    Network -->|Future events| Kernel
    Kernel --> Checks[Assertions]
    Kernel --> History[Bounded observations]
    History --> API
    Checks --> CLI
```

## Run state

```mermaid
stateDiagram-v2
    Design --> Preparing : Run
    Preparing --> Design : error or cancel
    Preparing --> Running : ready
    Running --> Paused : pause
    Paused --> Running : resume
    Running --> Results : stop or duration
    Paused --> Results : stop
    Running --> Failed : host limit or engine error
    Failed --> Design : return
    Results --> Design : return
```

A guest fault changes the affected service lifecycle. Other entities continue. Speed changes only adjust pacing.

## Cache miss with acknowledged fill

```mermaid
sequenceDiagram
    participant C as Client
    participant L as Balancer
    participant A as Compute
    participant K as Cache
    participant D as Database
    C->>L: get user:42
    L->>A: forward
    A->>K: get
    K-->>A: miss
    A->>D: read
    D-->>A: Alice
    A->>K: set Alice
    K-->>A: committed
    A-->>L: Alice
    L-->>C: Alice
```

This example explicitly waits for the cache write. Other applications can choose different response timing in their Go handler.
