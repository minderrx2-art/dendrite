# Workspace interaction design

Use the [workspace illustration](../../distributed-sandbox-readme/assets/workspace.png) for visual direction. Keep the dark canvas, labelled service cards, teal selection and aligned timing lanes. Use icons and text alongside colour. The release palette contains six services. Link is a tool. Pub/Sub and Storage stay out of the palette.

## Open and design

```text
DENDRITE     Projects                         [New] [Open folder]
Recent projects              | Learn by inspecting
Cache outage    ./outage     | [Two nodes]  [Cache aside]  [Job queue]
Missing folder  [Locate]     | Opens an editable copy. Run starts manually.
```

Open only folders under the local workspace root. Parse before replacing the current design. Show file, location and correction on errors. Unsaved changes offer Save, Discard or Cancel. New opens an empty graph with “Add a Compute node, then connect a second one.” Save asks for a project name once.

```text
[1] Echo • unsaved    [Save] [Validate] [Scenarios] [Tests]     [Run]
┌─────────────┬────────────────────────────────┬──────────────────────┐
│ [2] Library │ [3] Topology          Fit 100% │ [4] B · Compute      │
│ Client      │                                │ Config | Code | Info │
│ Compute     │    [ A ] ──────────── [ B ]    │ Cores         1      │
│ Balancer    │                                │ Cost          1 ms   │
│ Cache       │    + Add    Connect    Delete  │ Mailbox       100    │
│ Database    │                                │ [Expand editor]      │
│ Queue       │                                │                      │
├─────────────┴────────────────────────────────┴──────────────────────┤
│ [5] Workloads | Failures | Assertions                                │
│ 0 ms   A → B   echo   {"text":"hello"}   Once   [Edit] [Remove]     │
└─────────────────────────────────────────────────────────────────────┘
```

1. Run validates the current in-memory revision and compiles snippets. Show progress and Cancel. A failed build returns to Design with clickable diagnostics and preserves edits.
2. Drag or activate a palette item to add it. Allocate unique names. Duplicate names block Run.
3. Drag source to target or select Connect and choose endpoints. Preview orientation and bidirectional transport. Selecting a link edits its settings. Deletion previews affected workloads and references.
4. Single click selects, double click or Enter focuses the inspector. Code appears for Compute and Balancer only. Expand replaces the centre pane with Monaco, a hook selector, SDK hints and a diagnostics list. Jump back retains selection and cursor.
5. Creating the first qualifying pair inserts the startup row. Removal persists. Loading, reopening and running never regenerate it. Adding nodes keeps the visible row until edited. Removing its link removes the row with confirmation.

## Schedule and validate

```text
Scenario     [Continuous ▾]    Pace [1×]    Seed [42]
Traffic      client → lb      get-user      [Payload…]
Time         0 s        20 s        30 s        45 s
Rate         100/s      300/s       100/s       100/s
Failures                            db crash    db restart
Assertions   [50 s,70 s)  client.success_rate  ≥ 0.99   min 100
             [Add row] [Validate] [Back to graph]
```

Choose Burst, Concurrency or Rate. Preview the aggregate across client groups. The [load view](../04-simulation-engine/load.md) combines throughput, latency, failures and waiting counts with a selected request trace.

Select a row to edit target, time, recurrence and parameters. Mark invalid ranges inline. Show the resolved schedule before Run. Fixed mode requires a positive duration. Selecting an assertion highlights the measured service. Continuous execution reports a window once it closes.

## Observe, pause and inspect

```text
Echo   PAUSED   T+4 ms           [Resume] [0.5× ▾] [Stop]
┌────────────────────────────────┬────────────────────────────────┐
│ A ─────────────── B            │ B  Running  CPU 0/1  Waiting 0 │
│ Follow trace t1   Clear filter │ Info Config Code State Network │
│                                │ Metrics Events Logs            │
│                                │ stdout | stderr | system       │
├────────────────────────────────┼────────────────────────────────┤
│ Trace t1    0    1    2    3  4│ Throughput    p99    Errors    │
│ A           send         rx  ✓ │ Queue depth   CPU    Drops     │
│ B                rx  echo      │ Window [0, 4 ms] so far        │
└────────────────────────────────┴────────────────────────────────┘
```

Pause takes effect at the next event boundary. While paused the displayed time and state stay fixed. Use 0.25×, 0.5×, 1×, 2× or 4×. Keep pan, zoom, filtering and copying available. Disable mutation commands, including shortcuts. A continuous run with no work displays Idle until stopped. Stop retains the final view. Return to Design restores the frozen inputs. Starting a new run replaces retained results.

Select a message on the graph, timeline or Network tab to open the same drawer. Use the [trace reference](../../distributed-sandbox-readme/assets/message-trace.png) for lane layout. Show only measured transitions. Clicking a hop selects the corresponding logs and entity. State is labelled with its snapshot time, never implied to be historical.

```text
t1 / m2     B → A     reply to m1      Delivered
Sent 2 ms   Arrived 3 ms   Wait 0 ms   Processed 4 ms
Payload {"text":"hello"}               [Copy] [Parent] [Full trace]
Tests   1 passed   1 failed   0 pending
FAIL    success_rate   expected ≥ 0.99   actual 0.92   n=100
        [Focus window] [Inspect failures]
```

Show “No samples” before data arrives. Label missing payloads “Evicted” and partial streams “Gap”. On disconnect disable controls, reconnect and reconcile the active run before accepting commands. Preserve visible errors until dismissed.

## Interaction details

Use resizable left, right and bottom panes, initially 220 px, 380 px and 240 px. Keep 480 px for the canvas by collapsing the library then docking the inspector as an overlay. Save view preferences separately. Tab navigates controls, arrow keys cycle graph items, Escape closes the active overlay, Ctrl+S saves, Delete acts only with graph focus. Restore focus after closing. Reduced motion uses static counts and selected paths.
