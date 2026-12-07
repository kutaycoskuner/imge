<h1 align="center">
    Project Imge
</h1>
<h3 align="center">
    Study project: Web based node editor / matrix calculators / keyboard layouts
</h3>
<p align="center">
    Live: <a href="https://kutaycoskuner.github.io/imge/">kutaycoskuner.github.io/imge</a>
</p>
<!-- <p align="center">
    <a href="#">Docs</a> |
    <a href="#">Report an Issue</a> 
</p> -->

<p align="center">
    <img alt="SvelteKit 2" src="https://img.shields.io/badge/SvelteKit-2-orange?logo=svelte&logoColor=white" />
    <img alt="Svelte 5" src="https://img.shields.io/badge/Svelte-5-orange?logo=svelte&logoColor=white" />
    <img alt="Version" src="https://img.shields.io/badge/Version-0.48.0-blue" />
    <img alt="Project Start" src="https://img.shields.io/badge/project_start-21_Aug_2024-green" />
    <img alt="Last Update" src="https://img.shields.io/github/last-commit/kutaycoskuner/imge" />
</p>

<p align="center">
    <img alt="Graph editor in the light theme showing the feature map; the selected dashed link with a hollow triangle is shown in the Properties panel's Look section as the UML relation Realization" src="_display/0.32-graph_editor.png" />
    <br>
    <sub><i>v0.32.0 graph editor (light theme): the feature map, a dashed link with a hollow triangle selected, its Look section in the Properties panel (N) showing the UML relation, mark and line</i></sub>
</p>

<p align="center">
    <img alt="Keyboard layout page in the dark theme: a full-size keyboard with the FPS game example, keys coloured by category (movement blue, combat red, weapons orange, interaction green, communication violet, menus grey) with what they do, the layer chips above and the categories below" src="_display/0.32-keyboard_layout.png" />
    <br>
    <sub><i>v0.32.0 keyboard layout (dark theme): the FPS game example on a full-size keyboard, keys coloured by category, the modifier layers as chips</i></sub>
</p>

# Installation and Use

### Prerequisites

- **Node.js 18+**: [Install Node.js](https://nodejs.org/en/download/package-manager)

### Install and run

```bash
# 1. Clone the repository and go into it
git clone https://github.com/kutaycoskuner/imge.git
cd imge

# 2. Install packages
npm install

# 3. Start the development server: http://localhost:5173 opens the graph editor,
#    matrix calculator is at /matrix_addition, csv editor at /csv_editor,
#    keyboard layout at /keyboard_layout
npm run dev

# optional: run the unit tests
npm run test:unit -- --run
```

# Docs

- [Matrix calculator](docs/matrix-calculator.md): addition and multiplication with the size rule, each entry of the result written out, description boxes beside the calculation
- [CSV editor](docs/csv-editor.md): a table and its plain CSV text side by side, kept in the browser, saved copies, upload / drop / download (CSV, or JSON Lines / XML when every column has a unique title), example tables
- [Function plotting](docs/function-plotting.md): functions with animated parameters, continuity and slope, linear maps, projection, and data from a dropped CSV / JSON file as points and lines
- [Keyboard layout](docs/keyboard-layout.md): the keyboard layout page, layers, the keyboards, the keymap file format
- [Keyboard site](docs/keyboard-site.md): the keyboard page alone on a self-hosted server, without personal links (`SITE=keyboard` build, Docker image, homelab deploy; the page is the site's root `/`)
- [Graph editor canvas](docs/graph-editor-canvas.md): current feature set, camera, coordinate system, zoom, dot grid
- [Node and link editing](docs/graph-editing.md): mouse and keys, selection, copy / paste, undo / redo, link rules, link shapes, function reference for the graph store
- [Graph file format](docs/graph-format.md): JSON structure, format versions, adapters that upgrade older files
- [Saving graphs and the Esc menu](docs/graph-saving.md): folder access, graphs saved in the browser, save all as a folder, what is stored where, autosave, adding a menu to a page
- [Properties panel](docs/graph-properties-panel.md): the docked panel for the selection, what it shows, how to add a section (e.g. for a node type)
- [Text view (experimental)](docs/graph-text-view.md): the graph drawn with box-drawing characters, copy or download as plain text
- [Touch screens](docs/graph-touch.md): gestures on phones and tablets, the panel drawer, what needs the panel instead of a key
- [Augmentations](docs/graph-augmentations.md): logic that makes a graph do something, tested against checks first; Gravity: round dots sized by their links, a live layout that settles without overlaps; Tidy layout: nodes in columns along the links, few crossings, groups included
- [Layout algorithms](docs/graph-layout-algorithms.md): how Tidy layout (layered layout) and Avoid overlaps (link routing around nodes, without curls) work, step by step
- [Table and graph nodes](docs/graph-table-and-graph-nodes.md): tables with row and column styles; graphs inside graphs, embedded or linked (this browser, the folder), opened with a way back
- [Text and image nodes](docs/graph-text-and-images.md): text without a box, pictures (parts library, upload), scale, circuit parts next
- [UML class nodes](docs/graph-uml.md): the three-compartment class node, member notation, static / abstract members, property strings ({readOnly}), highlighting and format check, relations (inheritance, realization, aggregation ...)
- [Simulation layer (planned)](docs/graph-simulation.md): how graphs could later run: math nodes, textures, digital and analog circuits
- [Graph types](docs/graph-types.md): kinds of graphs imge could draw, which are possible today and what each still needs
- [Next steps](docs/next-steps.md): ideas for what to build next, with why, size and what each touches

The live site counts visits with a self-hosted analytics script (archrium); local runs (`npm run dev`, preview) are not counted.


# Features

- [x] basic ui buttons
- [x] assistance message
- [x] settings interface
- [x] color mode
- [x] endless 2d canvas: one camera for pan and zoom, nodes / dots / coordinates always in sync
- [x] pan by dragging empty space, follows the mouse at any zoom
- [x] zoom toward cursor (mouse wheel) and screen center (buttons)
- [x] fit graph: the whole graph is shown on load, and with the toolbar's fit button
- [x] faint dot grid that follows the canvas (spacing doubles when zoomed out), on / off with a toolbar button
- [x] node dragging snaps to half grid squares (Alt = free move), on / off with a toolbar button
- [x] version and last update (build date) in the bottom-left bar; the version comes from package.json
- [x] origin marker (dev only): red / green L at (0, 0) toward +x / +y (Blender axis colors)
- [x] coordinates tracker (world coordinates, x right, y up)
- [x] node rendering
- [x] rendering from json content
- [x] node movement (multi-select with Shift+click or a Shift+drag box moves together)
- [x] add / delete nodes (toolbar button or Shift+A, Delete)
- [x] copy / paste nodes with the links between them (Ctrl+C, Ctrl+V at the mouse)
- [x] undo / redo (Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z; a whole drag is one step)
- [x] UML class nodes (node type UML class): class name, attributes and methods in three compartments, member lines highlighted and checked against the UML notation, edited in the Properties panel; {static} members underlined, abstract classes and {abstract} methods in italics; property strings such as {readOnly} (Java final) and {query}
- [x] link line styles (solid, dashed, dotted) and end marks (arrow, open arrow, hollow triangle, hollow / filled diamond); UML relations (association, inheritance, realization, dependency, aggregation, composition) chosen by name in the Properties panel
- [x] groups (node type Group): hold the nodes dropped into them (Ctrl+drag takes one out); nodes made or pasted inside a frame join it; Ctrl+G groups the selection (or adds it to the one selected group), Ctrl+Shift+G ungroups; the Properties panel lists a group's contents, the frame wraps its children with a margin and moves them along; resize by the corner mark or in the Properties panel, never smaller than the children; nested groups
- [x] touch screens (phones, tablets): one finger works like the mouse (tap, double tap, drag; long press = Shift for box selection), two fingers pinch to zoom and pan; the Properties panel is a drawer on phones; Undo / Redo in the toolbar
- [x] text nodes (only text, no box: titles, headings, notes; colour, bold, alignment) and image nodes (a picture from the parts library or an uploaded file, with an input and an output, and a caption; show all / hide all captions in the Esc menu); both scalable by a corner handle or in the Properties panel
- [x] node shapes: square or circle (Properties panel) for nodes and groups; a circle group is a round frame around its children
- [x] node colours: border in the colour, dim fill of it; set in the Properties panel with a colour picker (saturation / brightness square, hue bar, tints and shades, presets; live on the canvas) or as hex, for one or several nodes
- [x] Properties panel docked on the right (N or toolbar, hideable, like Blender's sidebar): shows and edits the selected node, nodes or link (name, position, links, shape, arrow, route, corner) so nodes on the canvas stay minimal
- [x] new empty graph (Shift+N or the Esc menu; asks first if there are unsaved changes)
- [x] node name editing (double-click or F2)
- [x] link rendering
- [x] node linking (drag output to input, or F on two selected nodes; drag an input's end away to detach); many links per port, each link with its own id
- [x] link shapes: spline, straight line or manhattan (right angles, draggable corner); L changes the selected link, the Esc menu can show all links in one shape or apply one shape to all
- [x] arrows per link: forward, backward, both or none (D), optional mid-link chevrons; link names shown in the middle of the link (double-click or F2)
- [x] text view (experimental, toolbar button): the graph drawn with box-drawing characters (boxes, UML compartments, routed links with their line styles and marks); click to select, Copy text, Download .txt; image export follows it (the text as PNG / JPG / SVG)
- [x] port look for all nodes (toolbar button cycles it, or the Esc menu): filled, hollow, or hidden until the mouse is over the node; image export follows it
- [x] cycles (1 -> 2 -> 1) and self-loops: the link closing a cycle goes around its nodes, above or below (R), lane draggable
- [x] direction: left-to-right or top-to-bottom; Transpose (toolbar button or Esc menu) switches it, ports, links and routes follow; switching back restores the layout
- [x] export data as json (default name imgegraph-<date>-<NN>.json)
- [x] export the graph as an image from the toolbar's picture button: PNG (2x, transparent), JPG (2x, theme background) or SVG (full vector, transparent); the whole graph, as drawn, without selection or editing aids
- [x] point the editor at a folder on your computer: its imge graphs (also in subfolders) are listed by name and open with a click, or drop a graph file on the page; Chrome / Edge save into the folder (optional remember folder, autosave), Firefox / Safari read it and save by download
- [x] save graphs in the browser itself (any browser, no folder needed): the Esc menu's Saved tab lists them to open, save over, rename, download or delete; Save / Ctrl+S / autosave write back there; save them all as a folder on the computer (or as a .zip in Firefox / Safari)
- [x] table node: rows and columns of text, typed in place (double-click, Tab to the next cell); each row and column with its own look (size, opacity, bold, italic, underline, alignment, colour), rows over columns
- [x] graph node: another graph shown small inside this one, embedded in it or linked to a graph in the browser or the folder; double-click opens it, Back returns (an embedded one with the changes); embed a copy / save as separate graph
- [x] augmentations (Augment, top right): logic that runs on a graph after it passes its checks, one at a time; Gravity makes nodes round dots sized by their links that pull together, push apart and settle without overlapping (drag a dot to stir; stop with Revert, every node back where it was, or Keep layout, one undo step; not for graphs with groups yet); Arithmetic reads basic nodes named as numbers, + − × ÷ and = as a calculation and shows each result live (inputs left to right); Gravity test and Arithmetic test examples
- [x] Esc menu per page; the graph editor's has tabs Config / Examples / Keybindings (switch at the top right)
- [x] versioned graph format (now v7: nodes are id, type, typeVersion, position, ports with a kind, and content defined by their type; links have shape, arrow, line and mark), older files upgraded on load; a sample per version in static/data/samples, a sample node per node type version in static/data/node-types
- [x] example graphs in the Esc menu, grouped by category (mind mapping, math, circuits, software architecture, UI layout, other) (mind map, flowchart, search tree, lattice, architecture map, release process, UML class diagram, UI wireframes and a screen flow), one per kind of graph in [docs/graph-types.md](docs/graph-types.md)
- [x] keyboard layout page: what each key does with and without modifiers (Shift, Ctrl, Alt and their combinations), on an ANSI or ISO keyboard and a mouse (8 buttons, the wheel up / down) coloured by category, and in a list with search; click or press a key or mouse button to bind it, hold modifiers to see their layer; labels from your own keyboard layout (Chrome, Edge); JSON open / drop / download, examples (the graph editor's shortcuts, opened on a first visit; FPS game); profiles: several layouts saved in the browser under names, switched in the Esc menu, the active one saving every change, one name for a profile and its layout (save over, rename, download, delete); toolbar at the bottom left (menu, open, save, download) and the Esc menu in tabs: Config, Saved, Examples, How to use
- [x] csv editor: a table and its plain CSV text side by side (or one of them), both editing the same data; optional column titles and colours, edit marks; kept in the browser after every change, saved copies under a name (Esc menu); upload, drop or download (comma, semicolon or tab; JSON Lines or XML when every column has a unique title); example tables (Ankara places, world capitals, unit circle, route points); the graph editor's toolbar and hint line
- [x] function plotting: y = f(x) with parameters on sliders that animate, continuity / differentiability marks, f′ and the slope as a line; linear maps of the plane animated from the identity; the projection of u onto v; Data mode: drop a .csv / .tsv / .txt / .json / .jsonl file (or take the CSV editor's table) and plot its columns of numbers as lines and points, a scale per axis
- [ ] vertical / horizontal frameworks
- [ ] node content editing
- [ ] add / remove ports

Shortcuts (Shift+N, Shift+A, Ctrl+C, Ctrl+V, Ctrl+Z, Ctrl+Y, Ctrl+G, Ctrl+Shift+G, N, F2, F, L, D, R, Delete, +/-, Home, Ctrl+S, Ctrl+Shift+S, Esc) and link rules: [docs/graph-editing.md](docs/graph-editing.md#mouse-and-keys); the toolbar hints and menu buttons show their keys as key caps
