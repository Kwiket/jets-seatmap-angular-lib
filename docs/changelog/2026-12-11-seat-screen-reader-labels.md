# Screen reader labels on seats

**What:**
- With `config.wcag.gridSemantics` on, every seat gets a screen reader name (seat number, position, exit row or
  extra legroom, status or passenger, price, restriction) and its selected / disabled state, like the React lib.

**Why:** the same plane and the same values give screen reader users the same seat names in both libraries.

**Clients:** additive. With `wcag.gridSemantics` on, seats get `aria-label`, `aria-selected` and `aria-disabled`;
a custom seat (`componentOverrides.JetsSeat`) gets the same values in its `ariaLabel`, `ariaSelected` and
`ariaDisabled` inputs. Nothing visible changes. With the flag off (the default) nothing changes.

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221292619365773
