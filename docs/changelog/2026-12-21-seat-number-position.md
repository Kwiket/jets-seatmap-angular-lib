# Seat numbers stay in place on every site

**What:**
- The seat number no longer takes the line height of the page, so it stays in the same place on every site.
- The cross on unavailable seats stays centered on pages that set `svg { display: block }`.

**Why:** on some sites the seat numbers were too low and covered the white line of small seats.

**Clients:** on pages with their own line height the seat numbers move by a few px (usually up). Pages with the default
line height do not change.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221698525389112
