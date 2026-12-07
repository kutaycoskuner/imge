# Function plotting

Page: **function plotting** in the top links (`/function_plotting`). 2D plots of math functions with parameters that animate, linear maps of the plane animated from the identity, the projection of one vector onto another, and data from a file (CSV, JSON) as bars, points and lines. State as of 2026-12-05.

## The page

It looks and works like the graph editor:

- **The plot** is a frame in the middle of the page (the panel's border and shadow), 1806 × 754 at first (wide; smaller when the window or the space beside the panel is smaller)
    - drag an edge or a corner to resize it: the opposite side moves the other way, so it always stays centred; between 320 × 220 and the space there is (between the toolbar, the top links, the panel and the bottom line); the size shows while dragging; double-click an edge for the start size; kept in this browser
    - inside it: drag to move the plane (or a round handle: u, v, î, ĵ), the wheel zooms around the mouse; the mouse position shows in its bottom right corner
- **The panel** on the right is the graph editor's Properties panel (same look, shared styles): title "Function plotting (N)", sections that fold by their header (remembered), labelled rows, the colour picker. **N**, its chevron or the toolbar button hides it; while hidden, a tab on the right edge brings it back. On phones it starts hidden and opens as a drawer.
- **Toolbar** (bottom left, hints in the hint line): zoom in, zoom out, start view (Data: fit the data), play / pause, grid, show / hide the panel; then the buttons every page has, in the shared order (`$lib/toolbar.ts`, settings always at the bottom): open a data file (↑), the plot as PNG (image), **download** (↓: Data mode the table as `.csv`; Functions the shown functions' values as `imge-functions.csv`, x and each f(x) at 201 points across the visible part; greyed out in Linear map and Projection), settings (the gear: How to use)
- **Grid** (toolbar button, kept): faint squares (minor and major lines) or dots like the graph editor's dot grid; the icon shows the current one, the hint says what a click switches to
- **Esc menu**: How to use
- **Kept in this browser** (`localStorage`): mode, functions, parameters (value and range), matrix, u and v (`imge.plot.state`); folded sections (`imge.plot.foldedSections`); the hidden panel (`imge.plot.hidePanel`)

The **Plot** section chooses the mode: Functions, Linear map, Projection or Data; each keeps its own view.

## Functions

- One section per function: **y =** the formula, **Colour** (the graph editor's colour field and picker), **Shown**, **Remove**; **+ Add function** under them
- **Writing** (a small parser, no `eval`; `$lib/plot/expr.ts`)
    - numbers (`2`, `0.5`, `.5`, `1e-3`), `x`, `+ - * / ^` (`^` from right to left; `-x^2` is `-(x^2)`), parentheses
    - multiplication without `*`: `2x`, `3(x+1)`, `x sin(x)`, `(x+1)(x-1)`; names are whole words, so `xy` is one name: write `x*y`
    - functions: `sin cos tan asin acos atan sinh cosh tanh exp ln log` (base 10) `sqrt abs floor ceil round sign`, and `min max pow` with two values
    - constants: `pi`, `e`, `tau`; `y =` or `f(x) =` in front is skipped
    - a mistake is marked red with what is wrong and where (character position)
- **Parameters** section: every other name (`a`, `b`, `k`, `omega` …) gets a slider (1 in −5 … 5 at first) and an editable range; ▶ moves it back and forth between its ends (4 s a round trip, eased), starting where it is; the toolbar's ▶ plays or pauses all of them
- **Hover**: a guide line at the mouse's x and every shown function's value there (when the slope line is off; with it on, the tangent shows instead)
- Curves are sampled every half pixel and break where the function isn't defined, jumps across the screen, or at the breaks found below, so jumps and asymptotes aren't drawn as vertical lines

### Continuity and differentiability

Per function, **Breaks: mark them** (on at first) finds, on the visible part of the plot, where the function is not continuous or continuous but not differentiable ($lib/plot/calculus.ts), marks it on the plot and lists it under the function:

| Kind | Meaning | On the plot |
|---|---|---|
| jump | not continuous: the one-sided limits differ (`floor`, `sign`) | open dots at the limits, a filled dot at f(x) |
| asymptote | not continuous: f goes to ±∞ (`tan`, `1/x`, `ln` at 0) | dashed vertical line |
| hole | not defined at one point, the limit exists: removable (`sin(x)/x` at 0) | open dot at the limit |
| end of the domain | f stops being defined (`sqrt` at 0) | filled dot (defined there) or open dot |
| corner | continuous, the one-sided slopes differ (`abs` at 0) | diamond |
| vertical tangent / cusp | continuous, the slope goes to ±∞ (`sqrt(abs(x))` at 0) | diamond |

- How: f is sampled (600 even points plus integers and multiples of π/2, where breaks often sit); a step much bigger than its neighbours' is narrowed down by bisection: a real jump keeps its size however close the points get, a steep but continuous stretch doesn't; corners the same way on the slopes; slow asymptotes (`ln`) are told from domain ends by probing ever closer
- It is numerical: features narrower than the sampling (e.g. `sin(1/x)` near 0) can be missed; zooming in samples finer
- **f′: dashed** draws the derivative (central difference) in the function's colour, broken at the marked points

### Slope

**Slope: show** in the Plot section (off at first) draws the slope of every shown function as a line, the tangent through (x, f(x)), labelled with its value; ticked, a **Slope** section appears with its settings and values.

- At the mouse while it is over the plot, else at **x₀** (slider over the visible part, or typed); ▶ sweeps x₀ across the plot and back (8 s)
- The section lists f(x) and f′(x) per function; at a corner the two one-sided slopes are drawn as dashed half-lines and listed ("f′ doesn't exist: left −1, right 1"); where f is not continuous there is no slope ("not continuous here")

## Linear map

- **Matrix** section: where î and ĵ land (the matrix's columns), typed or set by **dragging the tips of î and ĵ** on the plot (snapped to tenths)
- **Animation**: t from 0 (the identity) to 1 (the map) in 1.6 s, eased; Play / Pause, Reset, or the t slider
    - in between, the matrix is the straight mix of the identity and the map (a rotation shrinks halfway through its turn: that mix, not a smaller rotation)
- **On the plane**: the original grid (faint), the moved grid (dimmed grey, the text colour faded), the unit square's image (yellow; area = |det|; red when the plane is flipped), an F (orange; reads mirrored when flipped), î (green) and ĵ (red)
- **Determinant** section: its value and what it means (areas × |det|; negative: flipped; 0: squashed onto a line or a point)
- **Presets**: rotation 45° and 90°, shear, scale, reflection across the y-axis, projection onto the x-axis and onto y = x, a singular map; a click sets the matrix and plays it

## Projection

After the projection figures of *Immersive Linear Algebra* (Ström, Åström, Akenine-Möller): two vectors you drag, the projection and the numbers.

- **Vectors** section: u (red) and v (blue), typed or **dragged by their tips** (snapped to tenths)
- **On the plane**: the line spanned by v (dashed), the projection of u onto it (cyan), the dashed perpendicular from u's tip with a right-angle mark (green), the angle θ between u and v (green arc)
- **Projection of u onto v** section: |u|, |v|, u · v, θ and cos θ, proj<sub>v</sub> u = (u · v / v · v) v and its signed length u · v / |v|
- **Animation**: Play drops u's tip down the perpendicular onto v's line (1.6 s); Reset, or the step slider
- Vector names are drawn as math letters (bold italic serif), in their colours, on the plot and in the panel

## Data

Plot a table of numbers: **drop a file anywhere on the page** (in any mode: it switches to Data), or Mode → **Data (CSV, JSON)** → **Open a file…** (the toolbar's upload button too), or **From the CSV editor** (the table open there, with its titles).

- **Accepted** (`$lib/plot/data.ts`, the list shows in the Data section until a table is open):
    - `.csv`, `.tsv`, `.txt`: values separated by commas, semicolons or tabs (found from the first line, as the CSV editor does; quotes as in a CSV). The first row becomes the **titles** when it holds text above numbers (`year,sales`); otherwise the columns are A, B, C …
    - `.json`: an array of objects `[{"x": 1, "y": 2}, …]` (titles = the keys, in the order first met; a missing key is an empty cell), an array of rows `[[1, 2], …]` (a first row of text = titles), or `{"data": [...]}`
    - `.jsonl`: one object (or row) per line; empty lines skipped; a broken line is named ("line 2 isn't JSON")
    - a `.txt` (or a file without an ending) starting with `[` is read as JSON, with `{` as JSON Lines
    - **numbers**: `12`, `-3.5`, `1e3`; with `;` between cells a decimal comma too (`1,5`). A column counts as numbers when every non-empty value is one; dates and words aren't plotted (listed under Series as left out). At most 200 000 rows are read
- **Guidance**: an empty Data plot shows a dashed box in its middle with what can be dropped, Open a file…, From the CSV editor and the samples; in the other modes the Plot section has a line pointing to Data ("Got a table? Drop a .csv or .json file …")
- **Samples** (section under Data, and on the empty plot): a name plots it, its ending (`csv ↓`; on the empty plot the file names after "download:") downloads the file as it is, a starting point for one's own data; one file per accepted format, computed sample values (no real measurements), in `static/data/plot/` and listed in its `index.json`:
    - *Monthly sales (bars)* (`.csv`): sales and costs per month, the month names as X (categories), bars side by side
    - *Dice rolls (bars)* (`.csv`): how often each face came up in 600 rolls, X whole numbers 1 … 6
    - *Damped oscillation* (`.csv`, comma, header row): position and velocity of a damped spring over time
    - *Growth models* (`.csv` with `;` and decimal commas): linear, exponential and logistic growth, 2000 to 2030
    - *Noisy measurements* (`.json`, array of objects): y about 2x + 1 with noise, x in any order (points); a text column (sensor A / B) left out
    - *Spiral* (`.jsonl`): an Archimedean spiral, one `{"x", "y"}` per line
    - *Sine harmonics* (`.tsv`): sin x, sin 3x / 3, sin 5x / 5 and their sum, the start of a square wave
- **Axes** section:
    - **X**, at first: a first column of labels when every row has one (month names, cities); else the first column of numbers when there are two or more; else the row number 1, 2, 3 …. The list offers **Numbers** (any column of numbers, Row number) and **Labels (as categories)**: a text column whose distinct values sit at 1, 2, 3 … in the order first met, written under the x axis instead of numbers
    - **Style**, in two groups, with a line under it saying which kind the data is:
        - **Discrete** (separate values: months, items, counts): **Bars**, each standing in the space up to halfway to its neighbours (80 % of the smallest gap between X values), several series side by side within it, from 0; or **Points**
        - **Continuous** (a quantity that changes smoothly: time, distance): **Lines and points**, or **Lines**
    - The style at first: bars when X is discrete (labels, or at most 24 distinct whole numbers: hours, months, dice faces; 31 years read as continuous); else lines and points when X is in order, like a time series, and points when it isn't, like coordinates. Bars over whole numbers label x at whole numbers only
- **Series** section: every other column of numbers, each with a tick (shown) and its colour (the curve colours in turn; the colour picker)
- **The plot**: each axis has **its own scale** (years along x, thousands along y), fitted to the data with a margin when a table opens or X changes; the toolbar's fit button fits again; the wheel and the zoom buttons zoom both axes alike; the grid and labels follow each axis (`View.ppuY`). Points join in row order; dots get smaller when many are on screen
- **Hover**: the nearest point within 14 px (a bar's top within 24 px) shows its column, (x, y) or (label, y), and row
- **Kept in this browser**: the table, X, style and series (`imge.plot.data`, apart from the rest: a table too big for the browser's storage is plotted but not kept)

## Files

| File | What it does |
|---|---|
| [src/routes/function_plotting/+page.svelte](../src/routes/function_plotting/+page.svelte) | The page: canvas, the panel's sections, toolbar, dragging, the animation loop, kept state |
| [src/lib/plot/expr.ts](../src/lib/plot/expr.ts) | The expression parser: text → function of x and parameters, errors with positions |
| [src/lib/plot/view.ts](../src/lib/plot/view.ts) | Plane ↔ canvas pixels, zoom and pan, grid steps and labels; an optional own scale for y (`ppuY`, Data mode) |
| [src/lib/plot/linear.ts](../src/lib/plot/linear.ts) | 2 × 2 maps: apply, determinant, the animation's in-between matrix, presets |
| [src/lib/plot/vectors.ts](../src/lib/plot/vectors.ts) | Dot product, length, angle, projection of u onto v |
| [src/lib/plot/calculus.ts](../src/lib/plot/calculus.ts) | Continuity and differentiability on an interval, one-sided slopes, the derivative ([calculus.spec.ts](../src/lib/plot/calculus.spec.ts): the textbook cases) |
| [src/lib/plot/data.ts](../src/lib/plot/data.ts) | Data mode, pure: reading .csv / .tsv / .txt / .json / .jsonl, titles, columns of numbers, series, labels as categories, discrete or continuous X and the bars' layout, fitting the view, the nearest point ([data.spec.ts](../src/lib/plot/data.spec.ts)) |
| [src/lib/plot/draw.ts](../src/lib/plot/draw.ts) | Canvas drawing: grid (a step per axis), curves, hover readout, the linear map and projection scenes, handles, data series (lines, points, bars, category labels) |
| [src/lib/plot/PlotHelpMenu.svelte](../src/lib/plot/PlotHelpMenu.svelte) | The Esc menu's How to use tab |
| [src/lib/plot/plot.spec.ts](../src/lib/plot/plot.spec.ts) | Tests for expr.ts, view.ts, linear.ts and vectors.ts |
| `static/styles/imge.css` ("Properties panel") | The panel's look, shared with the graph editor |

## Gotchas

- The parser throws a small error class inside and returns `{ message, at }`: an object literal thrown as `{ message, at }` lost its `message` in the production build (the minifier dropped it), so parse errors broke the built page while the dev server and the tests were fine
- The panel's styles came from the graph editor's component; in `imge.css` the rules that were written as `.properties-panel …` are `.properties-panel.properties-panel …`, the weight they had as scoped styles (otherwise PropColor's monospace hex field wins and the text shrinks)

## Changes

- 2026-12-05 — Data mode: drop or open a .csv / .tsv / .txt / .json / .jsonl file (or take the CSV editor's table) and plot its columns of numbers, X a column or the row number, lines and / or points, a scale per axis fitted to the data, hover shows the nearest point; kept in this browser; guidance on the empty plot and in the other modes; five sample files (static/data/plot/), one per accepted format
- 2026-12-05 — Data mode: discrete and continuous styles: bars (each in the space up to halfway to its neighbours, series side by side) for labels as X (months: categories under the axis) or a few whole numbers, lines / points for the rest; X list grouped Numbers / Labels, Style list grouped Discrete / Continuous with a note; samples Monthly sales and Dice rolls

- 2026-11-30 — the plot is a centred frame, resizable by its edges and corners (symmetric, min / max, double-click resets, kept); the slope tick moved to the Plot section, off at first; the linear map's moved grid in dimmed grey
- 2026-11-30 — continuity and differentiability marks and list per function, f′ dashed, the slope as a line (mouse or x₀, sweep); grid: faint squares or the graph editor's dots (toolbar button); subtler grid and axes
- 2026-11-30 — the graph editor's look: its Properties panel (folding sections, colour picker, N), full-window canvas, coordinates; renamed to function plotting (`/function_plotting`); Projection mode (drag u and v; projection, perpendicular, right angle, θ, numbers, animation); î and ĵ draggable in Linear map; vector names as math letters
- 2026-11-30 — first version (as "plot"): Functions (parameters with sliders and animation, hover values, asymptotes broken) and Linear map (animation from the identity, moved grid, unit square, î / ĵ, F, determinant, presets)
