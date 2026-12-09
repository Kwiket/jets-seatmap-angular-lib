# Availability colour, price and empty list like the React lib

**What:**
- Seat colour: availability entry colour, then the `*` colour, then the seat's own colour. Invalid colours are ignored.
- Price and currency come from the `*` entry when the seat entry has none. No price is shown without a currency.
- `availability: []` makes every seat unavailable; setting it to `null` / `undefined` leaves the map as it is.

**Why:** the same `availability` list gives the same seats in both libraries.

**Clients:**
- A seat entry without `color` next to a coloured `*` now uses the `*` colour (was: the seat's own colour).
- A seat entry without `price` / `currency` now takes them from `*` (was: no price / no currency).
- A price without any currency (`config.currencySign`, entry or `*`) is no longer shown (was: shown as a bare number).
- An invalid `color` is ignored and the seat keeps its own colour (was: used as is).
- `availability: []` now makes every seat unavailable, at load and later (was: ignored at load, full reload later).
- Setting `availability` to `null` / `undefined` after load keeps the map as it is (was: full reload from the API).
- Seats that become unavailable lose their price, passenger and extra props; their `color` in event data is the
  unavailable colour (was: kept).

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292628370677
