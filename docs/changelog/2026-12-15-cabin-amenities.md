# Cabin amenities per class like the React lib

**What:**
- Audio / video, power and Wi-Fi in the tooltip come from the cabin class of the seat. Before, every seat showed the data of
  the first class that had it.
- A seat feature with a text value and no icon shows its title and the text. Before, only the text.

**Why:** an economy seat could show a power socket that only business class has.

**Clients:** the lines of some seats change, in the tooltip and in `seat.features` of the events:
- No amenity line when the class of the seat has no data or the API sends no text for it.
- A value of the seat itself is used instead of the cabin value.
- Cabin power always has the key `power` and the title "Power plug". To hide it use `hiddenSeatFeatures: ['power']`;
  `['usbPort']` no longer hides it.

**Links:**
- Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292629291296
- Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221293000689095
