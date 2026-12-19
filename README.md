# SheetCraft

A spreadsheet in the browser with a formula engine written from scratch. No dependencies.

![SheetCraft](docs/screenshot.png)

```sh
npm start   # http://localhost:3000
npm test
```

**Formulas:** `+ - * / ^ &`, comparisons, cell references, ranges, `SUM AVG MIN MAX COUNT IF`.
**Errors:** `#CYCLE!`, `#DIV/0!`, `#VALUE!`, `#NAME?`, `#NUM!`, `#ERROR!`, and they spread to dependent cells.

Each formula is parsed into a function. Values are computed on demand and cached, so a cell is evaluated at most once per change, and a cell met again while it is being computed is a cycle.

## Limits

Columns A to Z and rows 1 to 99 (the page shows A to H, 1 to 14). No absolute references, copy and paste of formulas, or file import. Data is saved in the browser.
