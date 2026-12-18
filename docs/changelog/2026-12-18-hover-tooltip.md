# Hover tooltip stays open on the way to it

**What:**
- With `tooltipOnHover: true` on a desktop browser the built-in tooltip stays open while the cursor moves from the seat to
  it, like in the React lib. Before, it closed or showed another seat in the small gap between them.

**Why:** users could not reach the tooltip with the mouse.

**Clients:** only the built-in tooltip with `tooltipOnHover: true` on desktop; its look and place are the same. Click mode
and touch devices are unchanged.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292628887504
