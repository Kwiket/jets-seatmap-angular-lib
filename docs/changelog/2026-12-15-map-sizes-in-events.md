# Map sizes in events like in the React lib

**What:**
- `heightInPx` / `widthInPx` in `seatMapInited` and `layoutUpdated` are computed from the plane data, like in the React lib.
- A `config.width` change redraws the map without a new API request and sends both events again.

**Why:** both libs give the same numbers for the same plane and settings.

**Clients:** the numbers change; check code that sizes a container from them. The map itself looks the same at a fixed width.
- `heightInPx`: was the active deck without nose and tail. Now nose and tail are counted. `seatMapInited` = the whole plane
  with all decks; `layoutUpdated` = the deck on screen. For a container of the deck on screen use `layoutUpdated`.
- `widthInPx`: a bit smaller (by 2 x `fuselageStrokeWidth`).
- `horizontal: true`: height and width are swapped.
- List view: the size of the plane, the same as in the map view. Was the size of the list.
- `size x scaleFactor` is only close to the size on screen. For exact pixels measure the map element.
- `width` change: seats follow the new width (before, they kept the old size). `seatMapInited` comes again after every `width`
  change, also for hosts that use it as a one-time "map is ready" signal. An open tooltip closes.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292629435436
