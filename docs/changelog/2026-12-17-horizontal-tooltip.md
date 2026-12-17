# Tooltip place in horizontal view

**What:**
- With `horizontal: true` the built-in tooltip opens beside the seat, like the React lib: on the right, or on the
  left when the seat is in the right half and the tooltip fits there; near the top of the map, with an arrow that
  points at the seat.
- In horizontal view the tooltip is wide like in the React lib: up to 1.5 x the map height, features in 2 columns,
  Pitch / Width / Recline in one row each.

**Why:** In horizontal view the tooltip opened below or above the seat and could stick out of the map, so its
buttons were cut.

**Clients:** in horizontal view the built-in tooltip has a new place and a wider layout. Vertical view, custom
tooltip components and the `activeTooltipChanged` data are unchanged (only new optional fields).

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221592018231382
