# Tooltip behavior like the React lib

**What:**
- The tooltip has no close (x) button; the hover tooltip shows no buttons and closes at once, like in the
  React lib.

**Why:** the same plane and the same values behave the same in both libraries.

**Clients:** visible behavior changes, the same as in the React lib (no change to inputs or event payloads):
- Tooltip: no close (x) button in the header. Cancel, Escape and a click outside still close it.
- `tooltipOnHover: true` on a desktop browser: the tooltip shows no Cancel / Select buttons (a click on the
  seat still selects it) and is not a dialog. A custom tooltip gets `showActions: false` there. Touch
  devices: unchanged.
- `tooltipOnHover: true`: the tooltip closes at once when the cursor leaves it or leaves the seat
  (was: after 300 ms). Moving from the seat into the tooltip keeps it open.
- `tooltipOnHover: true`: no `seatMouseLeave` event when the cursor moves from the seat into the tooltip
  (one event less there).

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292628887504
