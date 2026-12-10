# Passengers and seat selection like the React lib

**What:**
- A new `availability` keeps selected seats and applies the passengers again.
- A new `passengers` list frees seats that no passenger holds any more.
- The next passenger to seat is the first one without `seat.seatLabel` (and not `readOnly`).

**Why:** the same `availability` and `passengers` give the same selection in both libraries.

**Clients:**
- New `availability`: a selected seat listed by its own label stays selected with its passenger (was: shown as
  available). A seat matched only by `*` is freed unless a passenger still holds it.
- New `availability` that makes a selected seat unavailable: the passenger loses that seat and is next to seat
  again (was: kept the seat).
- New `passengers` list: selected seats that no passenger holds become available (was: stayed selected); an
  empty list frees every selected seat.
- A passenger whose seat is unavailable is not placed on it and loses that seat; `passengersChanged` after load
  shows it without `seat` (was: the unavailable seat was shown as selected).
- A passenger with `seat` but no `seat.seatLabel` counts as not seated (was: seated).

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221293000359493
