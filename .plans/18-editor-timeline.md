# Plan 18 — Routine Timeline Editor

> Status: planned · Depends on: [10](./10-consumers.md), [17](./17-apparatus-consumers.md) · Blocks: —

## Goal

Replace the textarea-only editor with a **visual timeline** for building and reordering routines. Users add elements, group connections, and (FX) floor segments by direct manipulation — while live lint and D-score stay in sync.

Structured `Routine` becomes the editor's source of truth; text encoding remains available as an advanced/synced view.

---

## UX vision

### Mental model

The timeline is a **horizontal sequence of blocks** — one block per top-level AST node (`Element`, `Connection`, or `LineSegment`). Reading left-to-right matches routine order and floor choreography.

```
┌────────┐   ┌─────────────────┐   ┌──────────────────────────┐   ┌────────┐
│ I.19   │ → │ II.1 ╋ III.3    │ → │ NW→SW  II.1 ╋ III.3     │ → │ I.61   │
│  0.5   │   │  connection     │   │  floor segment           │   │  0.1   │
└────────┘   └─────────────────┘   └──────────────────────────┘   └────────┘
     ↑              ↑                          ↑                        ↑
  element      linked pair              zone container            element
```

### Layout (desktop)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ Header: apparatus · level · vault count (unchanged)                         │
├─────────────────────────────────────────────────────────────────────────────┤
│ Timeline toolbar: [+ Element] [+ Connection] [+ Floor segment*]  ·  Undo   │
├─────────────────────────────────────────────────────────────────────────────┤
│ ◀ ── [ block ] [ block ] [ block ] [ + ] ── ▶          ← horizontal scroll  │
├─────────────────────────────────────────────────────────────────────────────┤
│ Inspector (selected block)  │  D-Score  │  Diagnostics                      │
├─────────────────────────────────────────────────────────────────────────────┤
│ ▸ Source text (collapsed by default)                                        │
└─────────────────────────────────────────────────────────────────────────────┘
* Floor segment button hidden for non-FX apparatus
```

### Block types & affordances

| Block                | Visual                                                                      | Primary actions                                    |
| -------------------- | --------------------------------------------------------------------------- | -------------------------------------------------- |
| **Element**          | Chip: `copId`, D-value badge, group color                                   | Edit ID, delete, drag, connect-to-next             |
| **Connection**       | Fused chip group with `+` between elements; outer drag handle               | Add/remove element in group, ungroup, drag as unit |
| **LineSegment** (FX) | Container with corner path header (`NW→SW`); inner element/connection chips | Edit corners, add inner items, drag whole segment  |

### Add elements

1. **Gap insert** — hover between blocks reveals `+`; opens element picker at that index.
2. **Toolbar** — append element/connection/segment at end.
3. **Element picker** — searchable modal/panel:
   - Filter by group (I–IV), text search on `copId` + element name
   - Show D-value, restrictions badge for current level
   - Recent / favorites (localStorage, v2)
4. **Quick connect** — after picking element B with element A selected: offer "Connect A+B" (creates `Connection` node).
5. **Text paste** — paste `I.19, II.1+III.3` into source panel or timeline focus → parse → merge/replace with confirmation.

### Reorder

| Interaction               | Behavior                                                                  |
| ------------------------- | ------------------------------------------------------------------------- |
| **Drag block**            | Move top-level node; drop indicator between blocks                        |
| **Keyboard**              | `Alt+←/→` move selected block; `Delete` remove; `Enter` open picker       |
| **Touch**                 | Long-press to pick up; no drag-only path                                  |
| **Connection internals**  | Drag element within connection (reorder `+` chain); drag out to split     |
| **LineSegment internals** | Reorder inner nodes only inside segment; drag segment as unit on timeline |

**Constraints (lint-aware hints, not hard blocks in v1):**

- Moving a dismount out of last position → warning toast + diagnostic highlight
- Splitting a connection that earned CV → info toast ("connection bonus may change")

### Selection & inspector

Selecting a block opens the **inspector** panel:

- Element: editable `copId` field with validation; name + D-value from resolved catalog
- Connection: list of member elements with per-element remove
- LineSegment: `from` / `to` corner dropdowns; inner timeline (nested mini-strip)

Clicking a diagnostic scrolls timeline to the block whose `span` overlaps (when spans exist) or matches `context.counting` index.

### Lint overlay on timeline

Use `LintReport.context.counting` and `report.diagnostics`:

| State          | Block style                               |
| -------------- | ----------------------------------------- |
| In counting 8  | Solid border, full opacity, D-value badge |
| Non-counting   | Muted fill, dashed border                 |
| Error on block | Red left accent + icon                    |
| Warning        | Amber accent                              |
| NG (`II.?`)    | Distinct pattern + "NG" badge             |

Connection bonus: subtle `+CV` label between blocks when `report.score.connectionBonus` references that pair (FX/PB/HB/SR).

### Dual representation (AST ↔ text)

| Direction  | Mechanism                                                |
| ---------- | -------------------------------------------------------- |
| AST → text | `encodeRoutine(routine)`                                 |
| text → AST | `Parser.parsePermissive` (editor already uses this path) |

**Source of truth:** `Model.routine: Routine`. Derive `routineSource` for the collapsible text panel and for `LintRoutine` command (encode before lint, or lint structured routine directly — prefer structured lint via `RoutineLinter.layer` when available).

Bidirectional sync rules:

- Timeline edit → update AST → encode → debounced lint
- Text edit → parse permissive → replace AST if parse succeeds; on failure keep AST, show parse error in text panel only
- Apparatus change → keep AST if valid; else reset to apparatus default routine

### Apparatus-specific UX

| Apparatus | Timeline differences                                           |
| --------- | -------------------------------------------------------------- |
| FX        | Full block set; floor segment editor; EGR/CV overlays          |
| PH–HB     | No `LineSegment`; connection editor; group-colored chips       |
| VT        | Simplified: 1–2 vault chips only; no connections; vault picker |

---

## Architecture

### Model change (`apps/routine-editor`)

```ts
export const Model = S.Struct({
  apparatus: Apparatus,
  level: CompetitionLevel,
  vaultCount: VaultCount,
  routine: Routine, // canonical
  routineSource: S.String, // derived cache for text panel
  selectedBlockId: S.Option(S.String), // stable UI id per block
  lintGeneration: S.Number,
  maybeReport: S.Option(LintReport),
  maybeLintError: S.Option(S.String),
});
```

Each timeline block gets a **stable `clientId`** (UUID) stored in editor-only metadata — not in `Routine` AST. Map `clientId ↔ { nodePath }` for selection and drag. Rebuild map on structural edits.

### New messages

```ts
// Selection
SelectedBlock({ clientId: string | null })

// Structure
InsertedElement({ index, ref: ElementRef })
InsertedConnection({ index, refs: ElementRef[] })
InsertedLineSegment({ index, from?, to, refs })
RemovedBlock({ clientId })
MovedBlock({ clientId, toIndex })
UpdatedElementRef({ clientId, ref: ElementRef })
UpdatedLineSegmentCorners({ clientId, from?, to })
MergedIntoConnection({ leftClientId, rightClientId })
SplitConnection({ clientId, splitAfterIndex })

// Text panel
UpdatedRoutineSource({ source: string })  // existing; now parses → routine

// Catalog (command)
RequestedElementCatalog({ apparatus, level })
SucceededElementCatalog({ entries: CatalogEntry[] })
```

### Commands

| Command              | Purpose                                            |
| -------------------- | -------------------------------------------------- |
| `LintRoutine`        | Refactor to accept `routine: Routine` (structured) |
| `LoadElementCatalog` | Fetch filterable element list from `CodeOfPoints`  |

### Routine edit helpers

New module `apps/routine-editor/src/routineEdit.ts` (or `packages/routine-core/src/edit.ts` if reusable):

- `insertNode(routine, index, node)`
- `removeNodeAt(routine, index)`
- `moveNode(routine, fromIndex, toIndex)`
- `updateElementRef(routine, path, ref)`
- `mergeConnections(left, right)` / `splitConnection(conn, after)`

Pure functions over `Routine`; unit-tested in `routine-core` if promoted.

### View structure

Split `main.ts` into:

```
apps/routine-editor/src/
  main.ts              # Model, init, update, command wiring
  view/
    layout.ts          # shell
    timeline.ts        # strip, blocks, drag handlers
    inspector.ts       # selected block detail
    elementPicker.ts   # search + add modal
    sourcePanel.ts     # collapsible textarea
  routineEdit.ts
  blockRegistry.ts     # clientId ↔ nodePath
```

Foldkit constraints: use `html<Message>()` event handlers (`OnClick`, `OnDragStart`, …). If native DnD is awkward in foldkit, use **click-to-move** (select block → click gap) for v1 and add drag in v1.1.

---

## Implementation phases

### Phase A — Read-only timeline (MVP visualization)

- [ ] Refactor model to `routine: Routine` + derive encoded source
- [ ] Render horizontal block strip from `routine.nodes`
- [ ] Lint overlay: counting / non-counting / severity from `maybeReport`
- [ ] Collapsible source text panel (synced)
- [ ] Keep existing header controls and results panels

**Done when:** Loading default routine shows blocks; lint colors update live.

### Phase B — Add, remove, reorder

- [ ] `routineEdit` helpers + tests
- [ ] Gap `+` and toolbar append
- [ ] Remove block (with confirm for non-empty segment)
- [ ] Move via `Alt+arrow` and click-to-insert-move mode
- [ ] `InsertedElement` / `RemovedBlock` / `MovedBlock` messages

**Done when:** User can build `I.19, IV.3, I.61` without touching text.

### Phase C — Connections & floor segments

- [ ] Connection block UI (multi-element chip)
- [ ] "Connect to next" / merge / split actions
- [ ] FX `LineSegment` container + corner editor
- [ ] Hide segment UI for non-FX apparatus

**Done when:** Example `I.19, (NW→SW II.1+III.3), I.61` editable entirely in timeline.

### Phase D — Element picker

- [ ] `LoadElementCatalog` command wrapping `CodeOfPoints` lookup
- [ ] Searchable picker with group filters
- [ ] Inspector inline `copId` edit with catalog autocomplete

**Done when:** User can add `III.12a` from search without memorizing IDs.

### Phase E — Polish

- [ ] Pointer drag-and-drop (if foldkit supports cleanly)
- [ ] Diagnostic click → scroll to block
- [ ] Undo/redo stack (editor-local, AST snapshots)
- [ ] Mobile: vertical timeline fallback
- [ ] Keyboard shortcut help overlay

---

## Design notes

### Why AST-first

[mag-routine-linter.md](./mag-routine-linter.md) locks structured `Routine` as canonical input. A timeline is a direct view of that structure; keeping text as primary forces parse-on-every-keystroke and makes block identity fragile.

### Block identity

AST nodes lack stable IDs. Editor assigns `clientId` per top-level node (and per inner node inside segments). On reorder, IDs travel with nodes; on parse-from-text, regenerate IDs (selection clears).

### Empty routine

Show single dashed "Add first element" drop zone. Lint empty routine → no error, zero score.

### Performance

Typical routine ≤ 20 top-level nodes; no virtualization needed in v1. Catalog search may return 100+ elements — debounce 150ms.

---

## Tasks (checklist)

- [ ] `routineEdit` pure functions + tests
- [ ] Model migration: `routine` field, block registry
- [ ] `LintRoutine` structured input
- [ ] `timeline.ts` block renderer (3 node kinds)
- [ ] Lint overlay styles in `style.css`
- [ ] Inspector panel
- [ ] Element picker + `LoadElementCatalog`
- [ ] Source panel bidirectional sync
- [ ] Apparatus-specific toolbar visibility
- [ ] VT simplified timeline (1–2 blocks)
- [ ] Accessibility: focus order, keyboard move, ARIA labels on blocks
- [ ] Update [10-consumers.md](./10-consumers.md) web UI section (cross-ref)

---

## Done when

- User can compose a full FX routine in the timeline without editing raw text
- Reordering updates D-score and diagnostics within existing debounce
- Text panel stays in sync via `encodeRoutine` / `parsePermissive`
- `vp check` and `vp test` pass
- Works for all six apparatus with correct block set per apparatus

---

## References

- [mag-routine-linter.md](./mag-routine-linter.md) — routine syntax, AST shapes
- [10-consumers.md](./10-consumers.md) — current editor baseline
- [17-apparatus-consumers.md](./17-apparatus-consumers.md) — apparatus picker (done)
- `packages/routine-core/src/Routine.ts` — `Element`, `Connection`, `LineSegment`
- `packages/routine-core/src/Parser.ts` — `encodeRoutine`, `parsePermissive`
- `apps/routine-editor/src/main.ts` — foldkit Model/Update/View
