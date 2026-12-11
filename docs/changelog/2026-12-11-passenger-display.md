# Passenger badge, tooltip and seat list texts like the React lib

**What:**
- Passenger badge letters, the passenger line, measurements and the held-seat price in the tooltip, and
  the cabin and price cells of the seat list follow the React lib.

**Why:** the same plane and the same values look the same in both libraries.

**Clients:** visible text changes, the same as in the React lib (no change to inputs, outputs or event
payloads):
- Badge: a one-word `passengerLabel` gives its first 2 letters, upper-cased ("John" -> "JO"; was "J"). A
  label of 2+ words gives the first letters of the first 2 words, case kept ("john snow" -> "js"; was "JS").
- Tooltip of a held seat: a passenger without `passengerLabel` shows "Passenger <id>", translated (was:
  nothing, or the seat restriction text).
- Tooltip: `hiddenSeatFeatures` no longer hides pitch, width and recline; it still hides seat features.
- Tooltip of a held seat: a price the host passes in `passengers[].seat.price` is shown as is in the header
  (was: the `availability` price).
- Seat list, cabin cell: the class name on every row, in English: First, Business, Premium economy, Economy
  (was: the `customCabinTitles` name on the first row of a cabin, then the class code, e.g. "B").
- Seat list, price: a space between currency and price ("USD 29"; was "USD29"); `config.currencySign` is
  used when set.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292983788005
