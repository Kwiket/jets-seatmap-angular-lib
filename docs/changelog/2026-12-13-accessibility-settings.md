# Accessibility settings like the React lib

**What:**
- `config.wcag` settings switch the same things on and off as in the React lib.
- Nothing visible changes on screen.

**Why:** the same plane and the same values give the same behaviour for keyboard and screen reader users in both
libraries.

**Clients:** changes for screen reader and keyboard users:
- With `wcag.gridSemantics` off (the default), the map no longer has grid roles (`grid`, `row`, `gridcell`) or
  `aria-*` attributes. Seats are plain elements instead of buttons and are no longer Tab stops.
- With `wcag.landmarksAndSkipLink` off (the default), the `.jets-seat-map__region` wrapper is gone. Hosts that style
  this class will notice. The map is no longer marked as a tab panel.
- With `wcag.gridSemantics` off, a click on an unavailable seat now sends `tooltipRequested` (no tooltip opens).
- `seatJumpTo` to an unavailable seat sends `tooltipRequested` and no longer opens the tooltip.
- Escape closes the tooltip and focus returns to the seat when `wcag.keyboardNavigation` is on. Before, this
  followed `wcag.tooltipDialog`.
- With `wcag.keyboardNavigation` on, keyboard focus no longer jumps the page and scrolls only as much as needed.
  A deck switch no longer moves focus. Focus on a seat no longer opens the hover tooltip.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292616420338
