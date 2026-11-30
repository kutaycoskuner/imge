# Function plotting

Page: **function plotting** in the top links (`/function_plotting`). 2D plots of math functions with parameters that animate, linear maps of the plane animated from the identity, and the projection of one vector onto another. State as of 2026-11-30.

## The page

It looks and works like the graph editor:

- **The plot** is a frame in the middle of the page (the panel's border and shadow), 1806 × 754 at first (wide; smaller when the window or the space beside the panel is smaller)
    - drag an edge or a corner to resize it: the opposite side moves the other way, so it always stays centred; between 320 × 220 and the space there is (between the toolbar, the top links, the panel and the bottom line); the size shows while dragging; double-click an edge for the start size; kept in this browser
    - inside it: drag to move the plane (or a round handle: u, v, î, ĵ), the wheel zooms around the mouse; the mouse position shows in its bottom right corner
- **The panel** on the right is the graph editor's Properties panel (same look, shared styles): title "Function plotting (N)", sections that fold by their header (remembered), labelled rows, the colour picker. **N**, its chevron or the toolbar button hides it; while hidden, a tab on the right edge brings it back. On phones it starts hidden and opens as a drawer.
- **Toolbar** (bottom left, hints in the hint line): menu, zoom in, zoom out, start view, play / pause, grid, show / hide the panel, download the plot as PNG
- **Grid** (toolbar button, kept): faint squares (minor and major lines) or dots like the graph editor's dot grid; the icon shows the current one, the hint says what a click switches to
- **Esc menu**: How to use
- **Kept in this browser** (`localStorage`): mode, functions, parameters (value and range), matrix, u and v (`imge.plot.state`); folded sections (`imge.plot.foldedSections`); the hidden panel (`imge.plot.hidePanel`)

The **Plot** section chooses the mode: Functions, Linear map or Projection; each keeps its own view.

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

## Files

| File | What it does |
|---|---|
| [src/routes/function_plotting/+page.svelte](../src/routes/function_plotting/+page.svelte) | The page: canvas, the panel's sections, toolbar, dragging, the animation loop, kept state |
| [src/lib/plot/expr.ts](../src/lib/plot/expr.ts) | The expression parser: text → function of x and parameters, errors with positions |
| [src/lib/plot/view.ts](../src/lib/plot/view.ts) | Plane ↔ canvas pixels, zoom and pan, grid steps and labels |
| [src/lib/plot/linear.ts](../src/lib/plot/linear.ts) | 2 × 2 maps: apply, determinant, the animation's in-between matrix, presets |
| [src/lib/plot/vectors.ts](../src/lib/plot/vectors.ts) | Dot product, length, angle, projection of u onto v |
| [src/lib/plot/calculus.ts](../src/lib/plot/calculus.ts) | Continuity and differentiability on an interval, one-sided slopes, the derivative ([calculus.spec.ts](../src/lib/plot/calculus.spec.ts): the textbook cases) |
| [src/lib/plot/draw.ts](../src/lib/plot/draw.ts) | Canvas drawing: grid, curves, hover readout, the linear map and projection scenes, handles |
| [src/lib/plot/PlotHelpMenu.svelte](../src/lib/plot/PlotHelpMenu.svelte) | The Esc menu's How to use tab |
| [src/lib/plot/plot.spec.ts](../src/lib/plot/plot.spec.ts) | Tests for expr.ts, view.ts, linear.ts and vectors.ts |
| `static/styles/imge.css` ("Properties panel") | The panel's look, shared with the graph editor |

## Gotchas

- The parser throws a small error class inside and returns `{ message, at }`: an object literal thrown as `{ message, at }` lost its `message` in the production build (the minifier dropped it), so parse errors broke the built page while the dev server and the tests were fine
- The panel's styles came from the graph editor's component; in `imge.css` the rules that were written as `.properties-panel …` are `.properties-panel.properties-panel …`, the weight they had as scoped styles (otherwise PropColor's monospace hex field wins and the text shrinks)

## Changes

- 2026-11-30 — the plot is a centred frame, resizable by its edges and corners (symmetric, min / max, double-click resets, kept); the slope tick moved to the Plot section, off at first; the linear map's moved grid in dimmed grey
- 2026-11-30 — continuity and differentiability marks and list per function, f′ dashed, the slope as a line (mouse or x₀, sweep); grid: faint squares or the graph editor's dots (toolbar button); subtler grid and axes
- 2026-11-30 — the graph editor's look: its Properties panel (folding sections, colour picker, N), full-window canvas, coordinates; renamed to function plotting (`/function_plotting`); Projection mode (drag u and v; projection, perpendicular, right angle, θ, numbers, animation); î and ĵ draggable in Linear map; vector names as math letters
- 2026-11-30 — first version (as "plot"): Functions (parameters with sliders and animation, hover values, asymptotes broken) and Linear map (animation from the identity, moved grid, unit square, î / ĵ, F, determinant, presets)
