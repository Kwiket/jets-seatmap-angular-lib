# Deck switch like the React lib

**What:**
- The deck selector looks, sits and works like in the React lib: one toggle inside the map for any number of decks.
- `currentDeckIndex`, `rightToLeft` with `horizontal`, and the "View as list" button work like in the React lib.

**Why:** the same plane and the same values give the same look and behaviour in both libraries.

**Clients:** visible changes for multi-deck planes; no new or removed inputs or outputs; `layoutUpdated.currentDeckIndex`
now reports the deck really shown (an ignored index gives 0):
- The selector moved from a strip above the map into the map (top-left, top-right with `rightToLeft`). The strip
  and its class `.jets-seatmap-header` are gone, so the map moves up.
- The selector is 10 px bigger: padding is added to `deckSelectorSize` (40 px with size 30). The keyboard focus ring
  is white and magenta.
- With 3 or more decks there is one toggle (each click opens the next deck) instead of a row of tabs. The icon is
  turned on every deck but the first. The `deckPanelIdBase` input of `sm-jets-deck-selector` is no longer used.
- No selector with `singleDeckMode: false` or in the list view.
- `currentDeckIndex` is applied after each new plane loads, only in single-deck mode, and an index that does not
  exist is ignored (was: an empty map).
- With `horizontal` and `rightToLeft`, the box around the map scrolls to its right end after load and after each
  deck switch.
- The "View as list" button has the React lib style (right-aligned, blue border) and moves left with `rightToLeft`.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292629306739
