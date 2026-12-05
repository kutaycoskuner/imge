# CSV editor

Page: **csv editor** in the top links (`/csv_editor`). Edit a CSV file as a table and as plain text at the same time, keep tables in the browser, open and download files. State as of 2026-12-05.

## Using it

- **Views** (the window button in the toolbar, bottom left, goes through them; the choice is kept)
    - **Split**: the table on the left, its CSV text on the right (on narrow screens the text is under the table)
    - **Table** only, **Text** only
- **Both sides edit the same data**
    - typing in a cell changes the text at once
    - typing in the text changes the table as you type (one row per line, cells separated by the delimiter); the text is written again from the table when you leave it, so it always shows the file as it will be downloaded
    - pasting over the whole text (or into an empty one) takes the pasted table's delimiter
- **Top bar**
    - **name**: the file name for downloading and saving (`.csv` is added)
    - **delimiter**: comma, semicolon or tab; it changes the text and the downloaded file, not the cells
    - **titles**: `row 1 → titles` makes the first row the column titles (for a file with a header row); `titles → row 1` puts them back into the data
    - **drop a .csv file here to open it**: a reminder that a file can be dropped anywhere on the page; a click opens the file picker
- **Columns**
    - a **title** is optional: an untitled column shows its letter (A, B, C ...); titles are kept with each saved table, but not written to the file unless asked when downloading (a CSV needs no header row)
    - a **colour** (the `#rrggbb` after the title): the column's mark, and the text colour while editing one of its cells
    - drag `⋮⋮` to move a column; `+` (right of the titles) adds a column; `+ row` (the table's first line, top left) adds a row at the end and puts the cursor in it
- **Edit marks**: a cell changed since the table was opened shows in autumn yellow with a `!`; hover the `!` to see what it was. The status line counts them.
- **Toolbar** (bottom left, in the order every page shares, `$lib/toolbar.ts`): view, then new, open, save, download and settings (the gear, always at the bottom). Hovering a button says what it does in the hint line in the middle of the screen; what happened (opened, saved, downloaded) shows there for a moment and stays in the status line.
- **Esc menu**: **Saved**, **Examples**, **How to use** (the gear button opens it too)

## Files and this browser

- **Kept in this browser**: the open table (cells, titles, colours, delimiter, name and edit marks) is stored in `localStorage` (key `imge.csvEditor.document`) after every change, so a reload or a later visit continues where you were. The view is kept too (`imge.csvEditor.view`). A first visit opens the first example (Ankara places), so there is something to see; so does a visit that kept only an empty table.
- **Save** (disk button, or the Saved tab): keeps a copy under a name (`imge.csvEditor.saved`), asking before saving over a copy with the same name. Each saved copy keeps its own column titles and colours.
- **Saved tab**: every saved table with its size, titles and time; open, save over, download (without opening) or delete.
- **Open a file** (↑ button) or **drop** one on the page: `.csv`, `.tsv` or `.txt`; the delimiter is found from the first line (the one of `,` `;` tab used most, outside quotes); lines with nothing in them are left out; the file name becomes the table's name.
- **Download** (↓ button): first lists every edited cell (row, column, was, now), then saves the table in the chosen **format**. Option for all: clear the edit marks after downloading (on by default).
    - **CSV**: `name.csv` with the chosen delimiter and `\r\n` line ends; when there are titles, they can be written as the first row
    - **JSON Lines**: `name.jsonl`, one object per row, the titles as keys in the shown column order (`{"Place":"Anıtkabir","Latitude":"39.9250"}`). Option **columns of numbers as numbers** (on): a column whose every value is a plain number (`36`, `-3.5`, `1.50`, `1e3`) is written as numbers, its empty cells as `null`; a column with anything else (a word, `007`, `+1`, `1,5`) stays text, so a column never mixes the two
    - **XML**: `name.xml`, `<table name="…">` with a `<row>` per row; the values in elements named after the titles (`<Place>Anıtkabir</Place>`) when every title is a valid XML name, otherwise `<field name="first name">…</field>` for every value; `& < > "` escaped, control characters XML forbids left out
    - the format can also be chosen in the top bar (**as** .csv / .jsonl / .xml); with .jsonl or .xml the text side shows that format as a **read-only preview** of the download (dashed border, a label above it), following every change in the table; editing as text is in CSV (switch back to .csv); while JSON Lines and XML aren't possible, a guide line under the top bar says why and how to get them
    - JSON Lines and XML need a name for every value, so they are offered only when **every column has a title and no two titles are the same**; otherwise they are greyed out and the dialog says which column has no title or which title is used twice (type the titles in the column headers, or use `row 1 → titles`)
- **Replacing the open table** (new, open, example, saved copy) asks first when it changed since it was opened, saved or downloaded.
- Everything kept in the browser stays in this browser only; clearing the site's data removes it. Download a table to keep it elsewhere.

## Examples

In the Esc menu's Examples tab; files in `static/data/csv/`, listed in `static/data/csv/index.json` (`titles: true`: the file's first row is a header row and becomes the titles).

- **Ankara places (coordinates)**: twelve places in and around Ankara with district, latitude and longitude (WGS 84, approximate, 4 decimals) and kind; comma separated
- **World capitals (database)**: 22 capitals as a small database table: id, capital, country, latitude, longitude (approximate, 2 decimals), continent, hemisphere; one quoted name ("Washington, D.C.")
- **Unit circle points (x, y)**: a coordinate system sample: every 30° with the angle in degrees and radians, x = cos, y = sin (6 decimals), quadrant
- **Route points (x, y, z)**: a closed route as numbered points with notes; semicolon separated, one note quoted because it holds a semicolon

## CSV rules

- quoted cells may hold the delimiter, line breaks and doubled quotes (`""` for one `"`)
- rows end at `\n`, `\r\n` or `\r`; a last line break adds no empty row
- every row is as wide as the widest; missing cells are empty
- writing: a cell is quoted only when it holds the delimiter, a quote or a line break

## Files

| File | What it does |
|---|---|
| [src/routes/csv_editor/+page.svelte](../src/routes/csv_editor/+page.svelte) | The page: top bar, table, text, download list, toolbar, drop |
| [src/lib/csv/csv.ts](../src/lib/csv/csv.ts) | The data, pure: reading and writing CSV, the table, text to table, edit marks, titles, reading what the browser kept |
| [src/lib/csv/formats.ts](../src/lib/csv/formats.ts) | The other download formats, pure: JSON Lines and XML, and when they are possible (`keysProblem`) |
| [src/lib/csv/store.ts](../src/lib/csv/store.ts) | The state in the browser: the open table, saved copies, the view, files, examples, messages |
| [src/lib/csv/CsvSavedMenu.svelte](../src/lib/csv/CsvSavedMenu.svelte), [CsvExamplesMenu.svelte](../src/lib/csv/CsvExamplesMenu.svelte), [CsvHelpMenu.svelte](../src/lib/csv/CsvHelpMenu.svelte) | The Esc menu tabs |
| [src/lib/csv/csv.spec.ts](../src/lib/csv/csv.spec.ts), [formats.spec.ts](../src/lib/csv/formats.spec.ts) | Tests for csv.ts and formats.ts |

The function plotting page's Data mode can plot the table open here (**From the CSV editor**), see [function-plotting.md](function-plotting.md#data).

## Changes

- 2026-12-05 — download as JSON Lines or XML too, when every column has a unique title (formats.ts); JSON Lines can write columns of numbers as numbers

- 2026-11-29 — table and plain text side by side (Split / Table / Text), both editing the same data; kept in this browser after every change, saved copies under a name (each with its own titles), upload / drop / download; optional column titles (row 1 → titles, titles as the first row when downloading); the graph editor's toolbar and hint line; Esc menu with Saved, Examples (Ankara places with coordinates, route points) and How to use; drop hint
- 2026-08-08 — first version: table with column titles and colours, drag to reorder, edit marks, import / export with the list of edited cells
