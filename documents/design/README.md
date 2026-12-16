# Dendrite design handbook

**Design baseline v1 · documentation only.** Dendrite lets engineers and learners build a network of stateful services, change their behaviour with Go and explain a result from the messages that caused it. The [original brief](../distributed-sandbox-readme/README.md) records the starting point. The [decision register](decisions/README.md) identifies confirmed requirements, proposed defaults and evidence still needed. All examples describe future behaviour.

For architecture experiments, see [5,000 simultaneous requests](04-simulation-engine/load.md). Compare database pool sizes and follow one slow request through the workload.

Start with the [two-node walkthrough](11-testing/experiments.md#e1--first-message). For an architecture review, follow a request through the [diagrams](diagrams/README.md), then check the [outage](11-testing/experiments.md#e3--outage) against the failure rules.

| Design | Question answered |
|---|---|
| [01 Product and glossary](01-product/README.md) | What can someone accomplish in the first release? |
| [02 Workspace](02-user-experience/README.md) | What does the user see and control? |
| [03 Architecture](03-architecture/README.md) | Which module owns each decision? |
| [04 Simulation](04-simulation-engine/README.md) | When do effects happen? |
| [05 Entity catalogue](05-entities/README.md) | How does each service behave? |
| [06 Network](06-networking/README.md) | How does a request reach its destination? |
| [07 Go SDK](07-programming/README.md) | What can a handler do? |
| [08 Observability](08-observability/README.md) | How is each displayed value derived? |
| [09 Project and API](09-projects-and-api/README.md) | How do CLI, editor and server exchange data? |
| [10 Security](10-security/README.md) | Where are the trust boundaries? |
| [11 Verification](11-testing/README.md) | Which observations would establish correctness? |
| [12 Roadmap](12-roadmap/README.md) | Which uncertainties should be tested first? |

When changing a contract, update its decision, owning chapter and affected experiment together. The engine chapter owns time and tie ordering. The entity catalogue owns operation defaults. The metric dictionary owns denominators. Illustrations never override these rules.
