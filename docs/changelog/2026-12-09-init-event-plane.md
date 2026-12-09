# Add plane info to the init event

**What:**
- `seatMapInited` also sends `plane` (model, brand, nose type and more), like the React lib.
- New exported type `IPlaneData`.

**Why:** Same event payload as the React lib.

**Clients:** one new optional field in `seatMapInited`; nothing removed or changed.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292984638754
