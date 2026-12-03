# WCAG 2.2 AA refit (0.0.3)

**What:**
- Accessibility features for the seat map: keyboard navigation, grid semantics, live announcements,
  tooltip dialog, landmarks and skip link, list view, AA colour palette. See [`docs/ACR.md`](../ACR.md).
- All of them are **opt-in** via `config.wcag` (every flag defaults to `false`; `wcag.enabled: true` turns all on).
  The default palette stays the same.
- Horizontal layout and seat colouring aligned with the React lib. New `colorTheme.customSeatColorClasses`
  (colour per cabin class). Score colouring now depends only on `colorTheme.customSeatColorRanges`.

**Why:** Meet WCAG 2.2 AA without changing the look for current hosts.

**Clients:**
- **breaking:** new peer dependency `@angular/cdk@^21.2.0`. If missing: `npm install @angular/cdk@^21.2.0`.
- **breaking:** interactive seats render as `<button class="jets-seat">` instead of `<div>`. The `.jets-seat`
  class and `data-seat-number` stay; replace `div.jets-seat` selectors with `.jets-seat`.
- **breaking:** removed config keys `colorfulSeatsByScore`, `colorfulSeatsByClass` and
  `colorTheme.seatClassTints`. Use `colorTheme.customSeatColorRanges` / `customSeatColorClasses`.
