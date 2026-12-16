# Space at the nose and tail, wing position like in the React lib

**What:**
- The space between the seats and the nose / tail is the same as in the React lib, with any `deckHeightSpacing`.
- Wings start at the same row as in the React lib.

**Why:** both libs show the same plane for the same settings.

**Clients:** the map length changes, check pages with a fixed height:
- `deckHeightSpacing` not set now means 200, like in the React lib (before: no space). `0` still means no space.
- At `width: 400` the map is between 310 px shorter and 75 px longer. It gets longer only when `deckHeightSpacing` is not set.
- Wings move towards the tail when `deckHeightSpacing` is set. When it is not set, they stay.
- The "Deck: N" title takes less space on planes with 2 decks.
- Size numbers in events stay the same.
- `sm-jets-deck` used alone: the lower space and the title height change too. `getCabinSubDeckWingTopAdjust` has a new optional
  argument `deckHeightSpacing`.

**Links:** Tasks https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221534689774668,
https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292629360463
