# Selected seat color like the React lib

**What:**
- A selected seat keeps the color it gets from `availability` (seat entry, then `*`), like the React lib.

**Why:** the same plane and the same values look the same in both libraries.

**Clients:** a selected seat can change color (no change to inputs, outputs or event payloads):
- When `availability` gives the seat a color, a selected seat now shows that color (was: the seat's own color
  from the seat map data or `customSeatColorRanges`).
- No change when `colorTheme` sets `seatSelectedColor` or `forceThemeSeatColors`, for the preset themes, or when
  `availability` has no color.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221414580389027
