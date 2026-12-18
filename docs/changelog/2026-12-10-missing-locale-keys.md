# Add the missing locale keys

**What:**
- 28 text keys from the React lib added to all 19 languages, with the React texts: screen reader
  texts, seat list filters and sorting, the view toggle and 10 new seat features.

**Why:** the same texts as the React lib.

**Clients:** visible text changes, the same as in the React lib:
- Seat list filter and sort labels are translated (were English in every language). In English,
  "Price ↑" / "Price ↓" become "Price ascending" / "Price descending".
- Screen reader messages "cleared" and "Moved to seat" are translated. In English, the message after a
  jump to a seat becomes "Moved to seat 1A" (was "Move to seat 1A").
- When the tooltip lists one of the 10 new seat features, it shows its name (e.g. "Minibar") instead of
  the raw key (e.g. `minibar`).
- List view: the longer labels make the list a bit wider, so `widthInPx` in `seatMapInited` and
  `layoutUpdated` grows with it.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221293000507007
