# API request like the React lib

**What:**
- The request tells the API what the library can draw (`capabilities`: seat types, bulks, features), like the React lib.
- All fields of the host `flight` go to the API, now also `exitRowsLeft` and `exitRowsRight`.
- Every seat feature the API sends is shown, not only a fixed list.

**Why:** the API sends the same data to both libraries, and the user sees the same seat features.

**Clients:** more data on the map (no change to inputs, outputs or event names):
- More features in the tooltip and in `seat.features` of the events, e.g. "Extra privacy", "Minibar", "Personal TV in
  armrest". `hiddenSeatFeatures` works for them too. The tooltip still shows up to 12 lines, so a new feature can
  take the place of another one.
- A feature is a plus or a minus as the API says.
- `lang` is not case-sensitive: `'de'` now gives German texts. An unknown language is sent to the API as `EN`.
- The German text of `extraLegroom` is the same as in the React lib.
- Extra fields in the host `flight` object now reach the API. Empty values are still removed.
- The API may send newer seat types and bulks.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292619366041
