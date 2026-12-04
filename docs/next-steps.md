# Next steps

What could come next in imge, collected after 0.42.0 (gravity revert, UI layout examples). Each idea says what it is, why it's worth doing, how big it is and what it touches. They are ordered by value; the first is the recommended next one. Nothing here is decided: an idea moves into the work when it's picked, and out of this list when it's done.

State as of 2026-11-28 (graph format v7).

## Overview

| # | Idea | Size | Unlocks / helps |
|---|---|---|---|
| 1 | [Free node sizes and widget shapes](#1-free-node-sizes-and-widget-shapes) (recommended) | small–medium | UI layout, flowcharts, architecture maps |
| 2 | [Add and remove ports](#2-add-and-remove-ports) | medium | flowchart decisions, math / arithmetic nodes, UML |
| 3 | [Automatic layouts as augmentations](#3-automatic-layouts-as-augmentations) | medium | trees, lattices, package graphs, the feature map |
| 4 | [Mermaid import](#4-mermaid-import) (SBGN later) | medium | getting existing diagrams in |
| 5 | [Table size fields](#5-table-size-fields) | small | table nodes |
| 6 | [Gravity polish](#6-gravity-polish) | small–medium | the gravity augmentation |
| 7 | [Update icons](#7-update-icons) | small | the toolbar's look |

## The ideas

### 1. Free node sizes and widget shapes

**Recommended next.** Building the UI layout examples showed the biggest gap: every basic node has the same width, so a wireframe can't have a wide search bar, a full-width table row or a small icon button.

- **What:** a basic node can be resized (a corner handle like a group's frame; width and height in the Properties panel), and gets more shapes besides square and circle:
    - for UI layout: *input* (a field with a hint), *button*, *toggle*, *image placeholder* (a box with a cross)
    - for flowcharts: *start / end* (rounded ends), *decision* (diamond)
- **Why:** UI layout, flowcharts and architecture maps all need parts of different sizes; [graph-types.md](graph-types.md) lists "free node sizes" and "widget shapes" as what UI layout still misses, and decision / start / end shapes for flowcharts.
- **Size:** small to medium
    - optional `width` / `height` in the node's content (as groups already have), so the node type version may stay the same: older nodes without them look as before
    - the shapes are new values of `shape` in the basic node type's list
- **Touches:** the basic node type ([node-types.ts](../src/lib/graph/node-types.ts)), the node's drawing (GraphNode, imge.css), the resize gesture (reuse the group frame's), the Properties panel's Node section, the text view and the SVG export, the UI layout examples (redrawn with real sizes)

### 2. Add and remove ports

An open item in the README's feature list.

- **What:** add, remove, name and reorder a node's inputs and outputs (Properties panel, and a key).
- **Why:**
    - flowchart decisions with two labelled outputs (yes / no) instead of one output with named links
    - nodes with several inputs for math and the Arithmetic augmentation, instead of reading the order of links from left to right
    - UML and circuits want named ends too
- **Size:** medium. The graph format has kept ports as a list since v6, so the files are ready; the work is the editing, keeping links whose port is removed sensible, and the drawing of many ports.
- **Touches:** the graph store (operations, undo), the Properties panel, port layout in GraphNode, Transpose, the text view, the arithmetic reading (could read ports instead of positions)

### 3. Automatic layouts as augmentations

- **What:** more layouts next to Gravity in the Augment menu:
    - *Tree*: a root and its children in levels, for search trees and mind maps
    - *Layered*: nodes in columns by their longest path, for dependency graphs, flowcharts and processes. **Done** 2026-12-04 as **Tidy layout** ([graph-layout-algorithms.md](graph-layout-algorithms.md)); Tree is still open
- **Why:** the augmentation framework now has checks before running and a **Revert / Keep** stop, so a layout is safe to try; several examples are placed by hand today (Binary search tree, Subsets lattice, Package dependencies, the Feature map).
- **Size:** medium. The checks and the runner follow `gravity-run.ts`; the layouts themselves are pure functions with tests, like `gravity.ts`.
- **Touches:** [augmentations.ts](../src/lib/graph/augmentations.ts) (new entries and checks), new layout and runner files, AugmentMenu's `RUNNERS`, [graph-augmentations.md](graph-augmentations.md)

### 4. Mermaid import

From the process log ("mermaid"); SBGN (sbgn.github.io) is a similar, more specialised format for later.

- **What:** paste or drop a Mermaid flowchart (and later a class diagram) and get an imge graph: nodes, links with their labels, arrows and dashed lines, subgraphs as groups.
- **Why:** many people already write diagrams in Mermaid (READMEs, wikis); importing them is an easy way in, and the result can then be styled and laid out by hand.
- **Size:** medium. A small parser for the common part of the syntax, then a starting layout; it pairs well with idea 3 (Layered layout), otherwise every node starts on a grid.
- **Touches:** a new reader next to the JSON loading ([file-access.ts](../src/lib/graph/file-access.ts)), dropping files, an example, [graph-saving.md](graph-saving.md)

### 5. Table size fields

Offered earlier, not done yet.

- **What:** number fields for rows and columns in the Properties panel's Table section, besides inserting and removing one at a time.
- **Why:** making a 6 × 4 table today takes many clicks.
- **Size:** small. Growing adds empty rows / columns at the end; shrinking asks first when the cells it would remove have text.
- **Touches:** PropsTable, [table.ts](../src/lib/graph/table.ts) (resize with its tests)

### 6. Gravity polish

- **What:**
    - nodes with no links drift far away from the rest: keep them close (a stronger pull towards the middle for them, or a ring around the cluster)
    - graphs with groups are refused today: a group could move as one body with its nodes inside, or each group could be laid out on its own
- **Why:** the Gravity test example's two loose nodes end up at the edge of the screen; real graphs often have groups.
- **Size:** small (loose nodes) to medium (groups)
- **Touches:** [gravity.ts](../src/lib/graph/gravity.ts) and its tests, the "No groups" check in augmentations.ts

### 7. Update icons

From the process log.

- **What:** a pass over the toolbar's icons, so they share one style and size and say clearly what they do.
- **Size:** small
- **Touches:** `src/lib/icons/`, the toolbar components

## Changes

- 2026-11-28 — first version, after 0.42.0
