# Tooltip and deck selector accessibility like the React lib

**What:**
- The tooltip dialog, the 2-deck selector and the loading spinner work for screen reader and keyboard users as in
  the React lib.
- Nothing visible changes on screen.

**Why:** the same plane and the same values give the same behaviour for keyboard and screen reader users in both
libraries.

**Clients:** changes for screen reader and keyboard users (no change to inputs, outputs or event payloads):
- With `wcag.tooltipDialog` on, the tooltip has `aria-modal="false"` and an `aria-label` with the seat title. It no
  longer has `aria-labelledby` or `aria-describedby`, so the seat's amenities are no longer read when it opens.
  Home / End move to the first / last button, and the page no longer scrolls. When Select is not allowed, focus
  goes to Cancel, and the arrow keys skip Select.
- The 2-deck selector is a plain element, not a button. It is a `switch` with the label "Switch deck", a Tab stop
  and Enter / Space only with `wcag.landmarksAndSkipLink` on (was: always). This also applies when
  `sm-jets-deck-selector` is used directly: set its `switchSemantics` input to get the switch.
- The loading spinner does not spin when the user's system asks for reduced motion.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292604664885
