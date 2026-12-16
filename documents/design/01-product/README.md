# Product definition

An engineer should be able to explain why a database outage affected only some requests. A learner should be able to discover the same mechanism by inspecting one request at a time. Both use the same local experiments. Results describe configured behaviour and cannot predict production capacity.

## Release requirements

| ID | User outcome | Observable completion |
|---|---|---|
| P1 | Start without writing code | Connect two Compute nodes, run once and inspect one correlated echo |
| P2 | Share a design through version control | Save and reopen topology, settings, Go, initial data, assertions, schedule and layout |
| P3 | Change an application or routing decision | Editor offers typed hooks, diagnoses invalid code before start and shows different downstream traffic after a valid change |
| P4 | Explain real service behaviour | Trace a cache miss through the balancer to stored data and inspect a queue redelivery |
| P5 | Reproduce a stress condition | Predeclare load and failure schedules, inspect resource saturation and restart state |
| P6 | Investigate safely | Pause, inspect, resume, change pace and stop without changing a running experiment |
| P7 | Automate a regression | Run the same project headlessly and distinguish failed assertions from invalid input |
| P8 | Contain faulty snippets | Bound build, execution and output, observe unaffected services progressing |
| P9 | Explore a larger design | Author 25 services in the UI and evaluate 50 under a published workload |
| P10 | Test an architecture under load | Sustain 5,000 concurrent simulated root calls and explain a bottleneck using aggregate metrics and an individual trace |

**Priority.** P1 is the first visible milestone. P8 must be demonstrated before user-authored Go is enabled. All ten are MVP review criteria. Linux, a single local user, one active run, browser and CLI are the initial operating assumptions.

**Boundary.** Defer public deployment, collaboration, desktop packaging, replay, rewind, stepping, historical runs, live intervention, hot reload, arbitrary entity types, provisioning, nested systems, protocol stacks and vendor emulation. Later candidates include gateway, DNS, scheduler, object storage, Pub/Sub, streams, coordination, replication and sharding.

## Glossary

| Term | Meaning |
|---|---|
| Project | Editable definition plus source and layout |
| Run | One execution of a frozen project revision with fresh initial state |
| Entity / service | Independently addressed participant with a mailbox, configuration, state and lifecycle |
| Link | Bidirectional transport with an orientation used for discovery and initial addressing |
| Workload / scenario | Planned requests / planned changes to conditions |
| Virtual time | Elapsed time inside the experiment, independent of host execution duration |
| Event | Scheduled unit of work with a time and stable sequence |
| Mailbox | Waiting inbound work at one service, distinct from durable jobs in Queue |
| Request / reply | A call expecting one outcome / a message resolving that call |
| Trace / correlation | End-to-end causal grouping / association of a reply with one request |
| Hook / guest | A typed Go callback / its isolated executing instance |
| Commit | Point at which a mutation becomes visible and, for durable data, survives restart |
| Durable | Retained across simulated crashes within one run |
| Eviction | Removal under a stated retention or capacity rule |
| Assertion | Predicate evaluated by the engine over a time window or state snapshot |
