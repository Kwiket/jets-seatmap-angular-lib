# Seat number in the demo event log

**What:**
- The demo event log shows the real seat number (e.g. "41A") for tooltip, mouse click and mouse leave, not "?".
- The seat events e2e test checks the exact seat number in these log lines.

**Why:** The demo read `seat.number`; the emitted seat carries the number as `label`.

**Clients:** none

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221381148235578
