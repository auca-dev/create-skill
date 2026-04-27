# create-skill

Visual flowchart editor for designing Claude skills. Built as the graph-maker companion for the [`auca-create-skill`](https://github.com/auca-dev/MEMORY/tree/main/skills/auca-create-skill) skill.

Drag nodes (action / question / phase), connect them with edges, label decision branches, mark cycles. The editor compiles your tree into a structural markdown outline that downstream Claude turns into a real `SKILL.md`.

## Stack

- Vite + React 19 + TypeScript
- `@xyflow/react` for the canvas
- `react-markdown` + `remark-gfm` for the live structure preview
- pnpm

## Run locally

```bash
pnpm install
pnpm dev
```

Server pinned to `http://localhost:7070` (see `vite.config.ts`). Strict port — if 7070 is taken, dev exits.

## Use with `auca-create-skill`

Install the skill:

```bash
git clone https://github.com/auca-dev/MEMORY.git ~/Desktop/Auca/MEMORY
cp -r ~/Desktop/Auca/MEMORY/skills/auca-create-skill ~/.claude/skills/
```

The skill auto-clones this repo to `~/.claude/skills/auca-create-skill/create-skill/` on first run, then spins up the editor at `http://localhost:7070` during Phase 1.

## Buttons

- **reload from file** — re-read `tree.json` (use after Claude has written the file from the terminal side)
- **copy structure** — copy the markdown structure outline to clipboard (paste into Claude)
- **download structure** — save the same as `<slug>-structure.md`
- **download as png** — render the underlying mermaid via `kroki.io/mermaid/png`

## File-backed sync — `tree.json`

The editor and Claude share state through a file at the repo root: **`tree.json`** (gitignored).

- On mount, the editor `GET`s `/api/tree` (served by a Vite middleware) and seeds the canvas. If the file is missing, defaults to a single root node `X`.
- On every change (debounced 500 ms), the editor `PUT`s the current state back to `/api/tree`, which writes `tree.json`.
- Claude can `Read` / `Write` the same `tree.json` directly. After Claude writes, click **reload from file** in the editor to pick up changes.

**Schema:**

```json
{
  "nodes": [
    { "id": "root", "label": "auca-create-skill", "shape": "action", "x": 0, "y": 0 },
    { "id": "p1",   "label": "1. detect input",  "shape": "phase",  "x": 0, "y": 160 }
  ],
  "edges": [
    { "id": "e1", "source": "root", "target": "p1" },
    { "id": "e2", "source": "q1",   "target": "p5", "label": "NO", "side": true }
  ]
}
```

`shape` ∈ `{ "action", "question", "phase" }`. `side: true` routes the edge `right→right` for back-edges (loops). Edge `label` is optional. Coords are pixels.

## Node shapes

| Shape | Mermaid | Purpose |
|---|---|---|
| action (rectangle) | `["text"]` | A concrete step |
| question (oval) | `(["text"])` | A decision point; children are branches |
| phase (subroutine) | `[["text"]]` | A numbered stage / grouping of steps |

## Editing

- **double-click** any node label to edit (Enter commits, Shift+Enter newline, Esc cancels)
- **+ button** above/below a node to add a parent/child (popover picks shape)
- **× button** top-right to delete a node (incoming + outgoing edges auto-bridge)
- **drag any port** (top/bottom/left/right) to draw a connection
- **right-click** an edge for a context menu (delete)
- **double-click** an edge to add a label (e.g. "YES" / "NO" / "lgtm")

## Cycles

Cycles render as `↻ goto #id` markers in the structural outline. The editor uses `right→right` handle routing for back-edges to keep the visual clean.
