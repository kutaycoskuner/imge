# Layout algorithms

How the graph editor makes a busy graph readable. There are two algorithms, and they work together:

- **Tidy layout** moves the **nodes** (an augmentation: Augment → Tidy layout). It puts them in columns along the graph's direction, each node level with the nodes it is linked to, ordered so links cross as little as possible.
- **Avoid overlaps** draws the **links** (a display mode: toolbar, or Esc menu → Config → Links). Every link becomes a right-angled route around the nodes and the other links, without curls.

Tidy layout changes the graph (one undo step, or Revert). Avoid overlaps only changes how the links are drawn. Use both for the clearest picture: Tidy leaves free lanes between the columns, and the routing uses them.

State as of 2026-12-04.

- [The idea, by example](#the-idea-by-example)
- [Tidy layout](#tidy-layout)
- [Avoid overlaps (link routing)](#avoid-overlaps-link-routing)
- [Numbers](#numbers)
- [Limits](#limits)
- [Code and tests](#code-and-tests)
- [Changes](#changes)

## The idea, by example

The "Zugang" part of a database schema, arranged by hand for clarity: each table with a key points to the table the key belongs to.

```
  audit_events ──────┐
                     ├──▶ users
  api_tokens ────────┤
                     │
  users_roles ───────┘
       └────────────────▶ roles
```

The tables links come **from** stand left, the tables they point **to** stand right. `users` sits level with the three tables pointing to it, and `roles` sits under it in the same column. No link crosses another, and none passes through a table. Tidy layout does this for a whole graph, and the Zugang tables come out exactly like this; a test checks it (`tidy.spec.ts`, "the Zugang tables").

## Tidy layout

A **layered layout** (after Sugiyama, Tagawa and Toda, 1981), done separately in every **container**: the graph itself and each group. Groups are laid out inside first (innermost first), then each group moves as one block in the container around it. Everything is computed in **flow space**: columns run along x and nodes stack along y (top-to-bottom graphs are turned before and back after).

### 1. Containers and links between items

A container's **items** are its direct members: nodes and the groups inside it. A link counts between the two items holding its ends. A link from a table in group A to a table in group B therefore counts, at the top level, as a link from A to B, so groups follow the same direction as their tables. Links inside one item, and links to the item itself, are left out at this level.

### 2. Parts

Items linked to each other (directly or through others) form one **part** (a connected component, found with union-find). Each part is laid out on its own (steps 3 to 8). The parts are then packed in rows, biggest first, about 1.6 times as wide as high (step 9). A loose node or an unlinked group is a part of one.

### 3. Cycles

The layers need links that all go forward. A depth-first walk starts from the items nothing leads to. A link that comes back to an item still on the walk's path closes a cycle, so it is turned around **for the layout only** (the file keeps its direction). Example: `employees → departments` and `departments → employees` become two forward links.

### 4. Layers (columns)

- **Longest path:** an item's column is one more than the highest column of the items leading to it (in topological order). So every link goes from left to right.
- **Pulled forward:** an item nothing leads to (a source) moves to the column right before the first item it leads to. Otherwise every source would sit in column 0 and its links would be long.

### 5. Lanes for long links

A link spanning several columns (from column 0 to column 3, say) gets a **placeholder** in each column it passes: an invisible item 8 units high. The placeholders are ordered and placed like nodes, so the link keeps a free lane next to the nodes it passes instead of running through them.

### 6. Order in each column (few crossings)

- **Start:** the order the items have now (top to bottom), so an arrangement made by hand is kept where it can be.
- **Barycentre sweeps:** going right, each column is sorted by the average position of each item's neighbours in the column before. Going left, the same with the column after. Up to 24 sweeps, counting the crossings after each one and keeping the order with the fewest.
- **Swaps:** then two neighbours in a column swap places wherever that lowers the crossings with the two columns beside it, for up to 8 rounds.
- Two links cross when their ends lie in opposite order in two neighbouring columns. Placeholders take part, so long links count too.

### 7. Places across the columns (level with the neighbours)

Each item should sit at the **middle of the items it is linked to**, without overlapping the others in its column and without changing their order.

- That is a least-squares problem with order constraints. Shift each item by its share of the tight stack above it (the heights and gaps of the items before it). The wanted positions must then only be non-decreasing, which **isotonic regression** solves exactly in linear time (pool adjacent violators: neighbouring items that would cross are merged into one block at their weighted average).
- Items with more links weigh more. Placeholders weigh double, so lanes run straight.
- Repeated 12 times, alternating sides (towards the column before, then towards the column after), then once more towards both.
- Gaps: at least 40 units between two nodes, 14 next to a placeholder.

### 8. Space between the columns

Each column is as wide as its widest item, and items are centred in it. The space between two columns is 110 units, plus 12 for every link between them beyond the first, up to 280. Columns with many links get room for them to run (and for the routing below).

### 9. Groups and packing

- A **group** becomes a block: its inside layout with the frame margin around it (64 units; for a circle group, the circle through the corners plus 32). It is never smaller than its stored size.
- **Packing:** the parts of a container go in rows, biggest first, rows as wide as the widest part or as √(area × 1.6), with 96 units between parts and rows.
- **Placing:** the result is written back as each node's top-left corner (y up), with the graph's top-left corner where it was. A group's position is its block's top-left corner, so its frame wraps its nodes exactly.

### 10. In the editor

`tidy-run.ts` runs the checks, takes the nodes' **measured sizes** from the canvas (an unmeasured node counts as 194 × 60), computes the layout and glides every node there in 450 ms (eased). The whole run is one history session. The menu then offers:

- **Keep layout**: one undo step.
- **Revert**: the snapshot from the start back. Without other changes, it is the very graph from before (no undo step).
- **Again**: lays out from where the nodes are now. Move a node by hand to change the order, then Again.

## Avoid overlaps (link routing)

Every link becomes an **orthogonal route** (right angles, softly rounded corners) that goes around the nodes, keeps clear of the other links where it reasonably can, and turns as little as possible. It runs in flow space too: a link leaves its source to the right and enters its target from the left. The routes are worked out between animation frames and kept, so dragging stays smooth.

### 1. Obstacles and stubs

- Every node's box, **grown by 12 units** of clearance, is an obstacle. Group frames are not obstacles: they are background, and links go through them.
- Each link starts with a straight **stub** out of its source and ends with one into its target (at least 24 units, long enough for the end mark and end label). The stubs never move.

### 2. The grid

A **Hanan grid**: vertical lines at every obstacle's left and right edge, every stub end (and 12 units beyond it, so a link going back can get around), and a frame around everything; horizontal lines the same way. Then the **lines halfway between** neighbouring lines are added, so routes run in the middle of the gaps between nodes rather than along their edges. Grid points and grid segments inside an obstacle are blocked.

### 3. The search (A\*)

The links are routed **shortest first**, so short links get the direct ways and longer ones go around them. Each link is one A\* search over states (grid point, heading: right, left, down or up). The cost of a step:

| Part | Cost | Why |
|---|---|---|
| length | 1 per unit | short routes |
| a turn | 44 | the biggest: calm routes with few turns; a U-shaped detour costs two turns |
| a stretch another link already uses | 1.5 per unit, per link | lines apart where that is cheap |
| crossing another link | 8 | fewer crossings, but never at the price of a detour |
| going straight back | not allowed | no doubling back |

- Links **leaving the same port**, or **entering the same port**, share stretches and cross each other at no cost. They fan out from one point (fan in to one), so they don't hook around each other.
- The start may only leave to the right, and the goal is only reached moving right (into the target's stub).
- The heuristic is the straight right-angle distance to the goal (admissible: the search finds the cheapest route).

### 4. Straightening

The search's route can still take a detour where costs balanced out that way, for example stepping over a bundle of other links and coming back. Afterwards, from **each corner**, the route looks **straight across** to a later piece that lies on the same line (a later corner, or the point where a later piece crosses that line). It takes the shortcut when:

- no obstacle stands between,
- the shortcut is shorter than the way it replaces,
- and it doesn't turn the route straight back on itself.

```
  before:  ─┐  ┌──     a bump over other links        after:  ──────
            └──┘

  before:   ┌──┐       a hook next to the port         after:  ───┐
          ──┘  │                                                 │
               │                                                 │
```

The stubs are kept. This repeats until no shortcut is left.

### 5. Nudging

Links that still run on the same line and overlap are spread apart by 6 units each (less when many share it, never beyond the clearance), first the vertical pieces, then the horizontal ones. Each link stays traceable. The stubs never move. A piece is also **not** moved where that would turn a short piece next to it around or leave it shorter than 12 units: that would draw a little hook.

### 6. Drawing

The route's corners are rounded (radius up to 6, never more than half of either piece) and turned back from flow space. While a node is dragged, its links are drawn as plain right angles until their new route is ready a moment later. A link for which no route exists (shut in, e.g. inside overlapping nodes) is drawn the usual way.

## Numbers

Measured in headless Edge (counts on screen):

| Graph | Measure | Before | After |
|---|---|---|---|
| Schema-like graph: 35 tables in 5 groups, 42 links, scattered | overlapping tables | 17 | 0 (Tidy) |
| | overlapping groups | 10 | 0 (Tidy) |
| | pairs of links crossing | 140 | 9 (Tidy) |
| | link points through a table | 3092 | 0 (Tidy + Avoid overlaps) |
| Feature map (start graph, arranged by hand) | link points through a node | 65 | 0 (Avoid overlaps) |
| Package dependencies example | link points through a node | 318 | 0 (Avoid overlaps) |

Speed:
- Tidy: about 50 ms for the schema graph, about 0.6 s for 300 nodes and 450 links.
- Routing: about 60 ms for 40 nodes and 60 links, 140 ms for 64 nodes and 100 links.

## Limits

- **Hand layouts can be better.** Tidy follows rules and doesn't know what the graph means. On a graph already arranged with care, it may cross a little more: the feature map has 3 crossings by hand and 5 after Tidy. Revert is one click.
- **Crossings are found heuristically.** Fewest crossings is NP-hard, so the sweeps and swaps find a good order, not always the best.
- **Ports:** links are laid out from node to node, not from a table's row to a row.
- **Size:** Tidy refuses graphs with more than 1000 nodes. The crossing counts grow with the square of the links between two columns.
- **Back links** (cycles) still go backwards when routed, around the nodes: needed, not a curl.

## Code and tests

| File | What it does |
|---|---|
| `src/lib/graph/tidy.ts` | the Tidy layout: `tidyLayout` (containers inside out, parts, packing, back to graph positions), `layered` (steps 3 to 8), `isotonic`, `pack` |
| `src/lib/graph/tidy-run.ts` | runs it in the editor: checks, measured sizes, the glide, Keep / Revert / Again, one history session |
| `src/lib/graph/augmentations.ts` | the Tidy layout entry and its checks |
| `src/lib/graph/routing.ts` | Avoid overlaps: `routeLinks` (grid, A\*, port sharing, straightening, nudging), `straighten`, `simplify`, `roundedPath` |
| `src/lib/components/GraphLinks.svelte` | asks for routes between frames, keeps them, draws them |
| `tidy.spec.ts` | the Zugang tables as arranged by hand; no overlaps in and between groups (nested too); a crossing undone; top-to-bottom; cycles, self-loops, a loop of groups; the corner kept; 300 nodes in time; isotonic, pack, lanes |
| `tidy-run.spec.ts` | Keep (one undo step), Revert (the very graph from before), Again, a refused graph untouched |
| `routing.spec.ts` | around a wall, back link, self-loop, two links through one gap kept apart, a dense graph all routed and none through a node, a bump and a hook cut out, a detour around a node kept, never turned back, two links of one port sharing instead of hooking |

Using them: [graph-augmentations.md](graph-augmentations.md#tidy-layout) (Tidy layout in the Augment menu), [graph-editing.md](graph-editing.md#avoid-overlaps) (the Avoid overlaps display mode).

## Changes

- 2026-12-04 — first version: Tidy layout (layered layout with groups, barycentre ordering, isotonic placement, packing) and the Avoid overlaps routing (Hanan grid, A\* with turn / overlap / crossing costs, port sharing, straightening, nudging without hooks)
