# E2E: skip a demo flight with no schedule on the demo date

**What:**
- The six-flight screenshot test skips a flight when the API says "schedule is not found for the flight" and notes it in
  the test report. Any other load error still fails the test.

**Why:** the demo asks for flights a week ahead, and AS1002 does not fly on some holidays (e.g. Dec 24-25, Dec 31, Jan 1),
so the test failed on those days.

**Clients:** none (tests only; library and demo app unchanged).
