# Clicks inside custom seat and tooltip keep the tooltip open

**What:**
- A click on a custom seat (`componentOverrides.JetsSeat`) now opens its tooltip and keeps it open.
- A click inside a custom tooltip (`JetsTooltip` or `JetsTooltipView`) no longer closes it.

**Why:** Such clicks were taken as clicks on the empty map, so the tooltip closed at once. The React lib keeps it open.

**Clients:** only for apps that replace the seat or the tooltip: their tooltip now stays open as described above. Apps without `componentOverrides`: no change.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292603767236
