# Seat events with the same data as in the React lib

**What:**
- `tooltipRequested`, `seatMouseClick`, `seatMouseLeave`, `seatSelected` and `seatUnselected` send the same data as the React lib.
- With `tooltipOnHover: true` an unavailable seat sends events too.

**Why:** the same click gives the same data in both libs.

**Clients:** names of events and inputs do not change. The screen looks the same, except the `currencySign` line below.
- **breaking:** a passenger without a seat has `seat: null` (was: no `seat` key) after unselect or when the seat became unavailable.
  Use `if (!passenger.seat)`, not `seat === undefined`. The types of `IPassenger.seat`, `ISeatData.passenger` and
  `ISeatData.price` allow `null`.
- **breaking:** plus and minus features and `additionalProps` have `title: null`, the text is in `value` (pluses had the text in
  `title` and `value: true`). For a label use `title || value`.
- `config.currencySign` is now in `currency`, `price` and `passenger.seat` of the events. So the tooltip of a selected seat keeps
  it also after a new `availability` or `passengers` list (was the currency from `availability`).
- `tooltipOnHover: true`: `tooltipRequested`, `seatMouseLeave` and, with `externalPassengerManagement`, `seatMouseClick` also
  come for unavailable seats. In a custom tooltip check `seat.status` before you show a Select button.
- New data: `seat.passenger.seat` of a selected seat, `price: null` and `priceValue: 0` of an unavailable seat, `'USD 0'` and `0`
  of a listed seat without a price, `pitch`, `width`, `recline` and `additionalFeatures` when the API sends them.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292629478128
