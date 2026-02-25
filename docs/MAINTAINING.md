# Maintaining the Optical Modulator Tool

This document describes how the app is structured, how to extend it safely, and what to verify before shipping changes.

## 1. Repository Layout

- `index.html`: static shell for palette, toolbar, canvas, and properties panel.
- `styles.css`: all visual styling and interaction-layer z-index rules.
- `app.js`: state model, rendering, signal/math logic, interaction handlers, save/load/autosave.
- `playwright_run.py`: smoke + behavior checks (interference, UI operations, autosave state).
- `docs/MAINTAINING.md`: this file.

## 2. Runtime Data Model

Core in-memory objects in `app.js`:

- `nodes`: array of block objects.
- `connections`: array of links (`from`, `to`, `kind`).
- `portIndex`: map of `nodeId:portName` -> port metadata.
- `nodeElements` and `portElements`: maps from IDs to DOM elements.
- `plots`: map from `portId` to floating plot window state.

Node shape:

```js
{
  id: "node-7",
  type: "phaseShifter",
  x: 420,
  y: 180,
  params: { ... },
  ranges: { ... } // optional per-property slider min/max overrides
}
```

Connection shape:

```js
{
  id: "conn-12",
  from: "node-3:optOut",
  to: "node-9:optIn",
  kind: "optical" // or "rf"
}
```

## 3. Render/Compute Flow

Operations that mutate topology or parameters should follow this sequence:

1. Update model (`nodes`, `connections`, or `params`).
2. `updateConnections()` to redraw SVG links.
3. `recomputeAndRedraw()` to update signal propagation and plots.
4. `scheduleAutosave()` for user-triggered edits.

If you skip step 2 or 3, the UI can become stale.

## 4. Interaction Model

### Mouse / Pointer

- Drag block to move.
- Drag from port to port to connect.
- Click port to toggle a plot.
- Double-click block to open plot on its primary output.
- Click connection to select; Delete removes selection.

### Canvas Navigation

- Mouse wheel: zoom.
- Two-finger trackpad scroll: pan.
- Trackpad pinch (wheel with `ctrl/meta`): cumulative pinch distance drives zoom, gesture centroid drives pan.
- Touch drag: pan.
- Touch pinch: simultaneous zoom + pan around gesture midpoint.
- Safari `gesturestart/gesturechange/gestureend`: simultaneous zoom + pan support.

Browser note:
- On Safari gesture events, `event.scale` and gesture midpoint map directly to pinch distance and center.
- On browsers that only expose ctrl/meta wheel for pinch, we derive scale from cumulative wheel delta and use event client position as centroid proxy; interleaved scroll frames are folded into the same gesture to preserve simultaneous pan+zoom.

## 5. Save/Load and Autosave

Diagram data is JSON with:

- `nodes`
- `connections`
- `view` (`zoom`, `panX`, `panY`, display toggles)
- optional metadata (`savedAt`, `thumbnail`, etc.)

Loader resiliency logic:

- duplicate node IDs are normalized
- invalid connections are dropped
- endpoint direction/type constraints are revalidated

Autosave keys are versioned. On startup, legacy keys are cleaned once via marker key.

## 6. Adding a New Block Type

1. Add block definition in `NODE_DEFS`.
2. Add editable fields in `PROPERTIES`.
3. Add block type to `PALETTE_ORDER`.
4. Extend signal model functions for that block.
5. Update `renderNodeBody()` for compact label text.
6. Add/load defaults and verify save/load round-trip.
7. Add at least one Playwright assertion path touching the new block.

## 7. Connection Rules

`connectPorts()` enforces:

- output -> input only
- matching signal kind (`optical` vs `rf`)
- one incoming connection per input (`to` endpoint uniqueness)

If behavior changes here, validate interference and RF fan-out scenarios.

## 8. Testing Checklist

### Fast local checks

```bash
node --check app.js
python3 playwright_run.py
```

### Manual checks before release

1. Drag/drop, connect, disconnect, delete.
2. Zoom/pan with mouse, trackpad, and touch (if available).
3. Open/close/resize/expand plots.
4. Save, Save As, Load, and autosave recovery prompt.
5. Verify no detached connector fragments after moving nodes and zooming.

## 9. Common Failure Modes

- Detached link fragments:
  - stale/corrupt loaded topology
  - SVG clipping under transformed scene
  - excessively large Bézier control distance

- Ghost nodes after load:
  - duplicate IDs in persisted data
  - stale autosave snapshots from prior schema versions

- Plot panel clipping:
  - CSS overflow/height issues in expanded mode

## 10. Safe Refactor Strategy

When touching `app.js`, keep changes narrow and staged:

1. Input handlers (`pointer`, `wheel`, `gesture`) first.
2. View transform + connection redraw second.
3. Load normalization last.

Then run smoke checks and preserve screenshots/logs for regression tracking.

## 11. Browser Notes

- The app is static and can run from file URL, but localStorage behavior is more predictable via `http://` (local server).
- Gesture event behavior is browser-dependent. Trackpad pinch fallback via wheel `ctrl/meta` is kept for compatibility.
