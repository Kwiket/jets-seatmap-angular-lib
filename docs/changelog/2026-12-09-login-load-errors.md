# Login and load errors like the React lib

**What:**
- Login sends the API key with `apiAuthorizationScheme` (default `Bearer`, as before).
- `seatMapInited.error` and `loadError` use the React texts.
- A flight without seat details reports an error; storage errors no longer stop the map.

**Why:** the same failure gives the same result in both libraries.

**Clients:**
- Hosts with a custom `apiAuthorizationScheme`: login now sends `<scheme> <apiKey>` (was: always `Bearer <apiKey>`).
- Login failure: `getData: <status> - <message>` (was: `postData: <status> - <message>`); no token in the answer:
  `Unable to authenticate` (was: `postData: ? - Failed to obtain access token from seatmaps API`).
- API error inside a successful answer: the plain API text, e.g. `schedule is not found for the flight`
  (was: `postData: ? - schedule is not found for the flight`).
- Answer without seat details: error `data is not found for the flight: <id>` (was: empty map, no error).
- The red error line under "No seat map available" is gone; the text is still in `seatMapInited.error` and `loadError`.
- Private mode or full storage: the map loads and a message is logged (was: could fail to load).
- Load errors (`postData: <status> - <message>`) are unchanged.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221293000527223
