import { Injectable } from '@angular/core';
import {
  IApiSeatmapResponse,
  IAvailableSeatsData,
  IConfig,
  IDeckData,
  IExistingSeatsLabelsInfo,
  IFlight,
  IMediaData,
  IPassenger,
  IPlaneData,
  ISeatData,
  ITooltipData,
  TSeatAvailability,
} from '../types';
import { DEFAULT_COLOR_THEME, ENTITY_STATUS_MAP, ENTITY_TYPE_MAP } from '../constants';
import { JetsSeatMapApiService } from './jets-seat-map-api.service';
import { JetsSeatMapPreparerService } from './jets-seat-map-preparer.service';
import { getAvailableCabins, filterDeckByCabin } from '../utils/cabin-utils';

/**
 * React parity for `passenger.seat` (service.js:44-63). Promotes the Angular
 * internal seat record (numeric `seat.price`, optional `seat.currency`) into
 * the public payload: `seatLabel`, formatted `price` string ("USD 33" / "33"),
 * `priceValue` numeric, and `currency`. Fields that have no source value are
 * omitted entirely — React skips them implicitly via `undefined` keys; we
 * strip the same way so integrators see `{ seatLabel }` instead of
 * `{ seatLabel, price: undefined, ... }`.
 */
/**
 * React parity (data-helper.js `validateColor`): only a valid CSS colour is
 * used. Without the CSS API (e.g. server rendering) any non-empty string passes.
 */
function isValidColor(value: string | undefined): value is string {
  if (!value) return false;
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return true;
  return CSS.supports('color', value);
}

function buildPassengerSeat(seat: ISeatData, currencySign?: string): IPassenger['seat'] {
  const { price, currency, priceValue } = getEventPrice(seat, currencySign);

  const payload: NonNullable<IPassenger['seat']> = { seatLabel: seat.number as string };
  if (price != null) payload.price = price;
  if (currency !== undefined) payload.currency = currency;
  if (priceValue !== undefined) payload.priceValue = priceValue;
  return payload;
}

/**
 * Price fields of the seat events, like React (service.js `setAvailabilityHandler`):
 * `config.currencySign` wins over the currency of the seat, a listed seat without a
 * price has price 0, an unavailable seat has `price: null`. Without `availability`
 * (no `priceValue` on the seat) only the data of the seat itself is sent. The price
 * text is left out when the currency is unknown (React sends "undefined 0").
 */
export function getEventPrice(
  seat: ISeatData,
  currencySign?: string
): { price?: string | null; priceValue?: number; currency?: string } {
  const hasAvailability = seat.priceValue !== undefined;
  const ownPrice = typeof seat.price === 'number' ? seat.price : undefined;
  const priceValue = ownPrice ?? seat.priceValue;
  const currency = (hasAvailability && currencySign) || seat.currency;

  if (hasAvailability && seat.status === ENTITY_STATUS_MAP.unavailable) return { price: null, priceValue, currency };
  if (currency && priceValue !== undefined) return { price: `${currency} ${priceValue}`, priceValue, currency };
  return { price: ownPrice === undefined ? undefined : String(ownPrice), priceValue, currency };
}

/**
 * React parity (service.js:209-226): badge letters. No label -> `P{n}`; one
 * word -> first 2 letters upper-cased ("John" -> "JO"); 2+ words -> first
 * letters of the first 2 words, case kept ("John Snow" -> "JS").
 */
function getPassengerAbbr(label: string | undefined, index: number): string {
  if (!label) return `P${index}`;
  const words = label.split(' ');
  return words.length > 1
    ? words
        .slice(0, 2)
        .map(w => w[0] ?? '')
        .join('')
    : label.substring(0, 2).toUpperCase();
}

/**
 * React parity (service.js:152-153): a passenger whose seat is unavailable
 * loses that seat (`seat: null`, as on unselect). React changes the passenger in
 * place; here it is copied, inputs stay untouched.
 */
export function clearPassengerSeatsOnUnavailable(content: IDeckData[], passengers: IPassenger[]): IPassenger[] {
  const unavailable = new Set<string>();
  for (const deck of content) {
    for (const row of deck.rows) {
      for (const seat of row.seats) {
        if (seat.type === ENTITY_TYPE_MAP.seat && seat.number && seat.status === ENTITY_STATUS_MAP.unavailable) {
          unavailable.add(seat.number.toUpperCase());
        }
      }
    }
  }

  return passengers.map(p => {
    if (!p.seat?.seatLabel || !unavailable.has(p.seat.seatLabel.toUpperCase())) return p;
    return { ...p, seat: null };
  });
}

@Injectable({ providedIn: 'root' })
export class JetsSeatMapService {
  constructor(
    private apiService: JetsSeatMapApiService,
    private preparer: JetsSeatMapPreparerService
  ) {}

  async getSeatMapData(
    flight: IFlight,
    availability: TSeatAvailability | undefined,
    passengers: IPassenger[] | undefined,
    config: IConfig
  ): Promise<{
    content: IDeckData[];
    media?: IMediaData;
    availableCabins: { code: string; title: string }[];
    availabilityData?: IAvailableSeatsData;
    plane?: IPlaneData | null;
    apiResponse?: IApiSeatmapResponse;
  }> {
    const apiResponse = await this.apiService.getSeatmapData(
      {
        // React parity (api.js): all host fields go to the API.
        ...flight,
        lang: config.lang,
        units: config.units,
      },
      config
    );

    return {
      ...this.prepareSeatMapData(apiResponse, flight, availability, passengers, config),
      media: apiResponse.media,
      availabilityData: apiResponse.availabilityData,
      plane: apiResponse.plane,
      apiResponse,
    };
  }

  /** Builds the content from an API answer, without a request. The answer is not changed. */
  prepareSeatMapData(
    apiResponse: IApiSeatmapResponse,
    flight: IFlight,
    availability: TSeatAvailability | undefined,
    passengers: IPassenger[] | undefined,
    config: IConfig
  ): { content: IDeckData[]; availableCabins: { code: string; title: string }[] } {
    let content = this.preparer.prepareContent(apiResponse, config);

    // Compute available cabins from full (unfiltered) content
    const availableCabins = getAvailableCabins(content, config.lang);

    // Filter by cabin class if a specific class is requested
    if (flight.cabinClass && flight.cabinClass !== 'A') {
      content = content.map(deck => filterDeckByCabin(deck, flight.cabinClass));
    }

    if (availability) {
      content = this.setAvailabilityHandler(content, availability, config);
    }

    if (passengers?.length) {
      const withAbbr = this.addAbbrToPassengers(passengers);
      content = this.setPassengersHandler(content, withAbbr);
    }

    return { content, availableCabins };
  }

  /**
   * React parity (service.js:80-131). `config` is optional: it gives
   * `currencySign` and the unavailable-seat colour; without it the defaults
   * apply. Label match stays case-insensitive.
   *   - `null` / `undefined`: content unchanged; `[]`: every seat unavailable.
   *   - Price, currency and colour fall back to the `*` entry per field.
   *   - Entry `price: 0` stays 0 (free); React's `||` would take the `*` price.
   *   - The price is dropped when there is no price or no currency at all,
   *     so it never shows as "undefined 50" or "50".
   *   - An invalid colour is ignored: the seat keeps its own colour. A seat
   *     matched only by a `*` without colour keeps its own colour too.
   */
  setAvailabilityHandler(
    content: IDeckData[],
    availability: TSeatAvailability | null | undefined,
    config?: IConfig
  ): IDeckData[] {
    if (!availability) return content;

    const availMap = new Map<string, (typeof availability)[0]>();
    let wildcard: (typeof availability)[0] | undefined;

    for (const a of availability) {
      if (a.label === '*') {
        wildcard = a;
      } else {
        availMap.set(a.label.toUpperCase(), a);
      }
    }

    const currencySign = config?.currencySign;
    const theme = config?.colorTheme ?? {};
    const unavailableColor =
      theme.notAvailableSeatsColor || theme.seatUnavailableColor || DEFAULT_COLOR_THEME.seatUnavailableColor;

    return content.map(deck => ({
      ...deck,
      rows: deck.rows.map(row => ({
        ...row,
        seats: row.seats.map(seat => {
          if (seat.type !== ENTITY_TYPE_MAP.seat) return seat;

          const seatLabel = seat.number?.toUpperCase();
          const entry = seatLabel ? availMap.get(seatLabel) : undefined;
          const source = entry ?? wildcard;

          if (!source) {
            return {
              ...seat,
              status: ENTITY_STATUS_MAP.unavailable,
              color: unavailableColor,
              price: undefined,
              priceValue: 0,
              currency: undefined,
              passenger: null,
              passengerTypes: ['ADT', 'CHD', 'INF'],
              additionalProps: undefined,
            };
          }

          // React parity (service.js:104-119) — entry and wildcard contribute
          // independent additionalProps lists, concatenated entry-first. When
          // only the wildcard matches, just the wildcard's list flows through.
          const mergedAdditional = [...(entry?.additionalProps ?? []), ...(wildcard?.additionalProps ?? [])];
          const additionalProps = mergedAdditional.length
            ? this.preparer.prepareSeatAdditionalProps(mergedAdditional)
            : undefined;

          const currency = entry?.currency ?? wildcard?.currency;
          const hasCurrency = !!(currencySign || currency);
          const price = entry?.price ?? wildcard?.price;
          const color = entry?.color || wildcard?.color;

          // React parity (service.js:97, 113-118): a selected seat stays
          // selected when its own entry is listed; a `*`-only match frees it.
          // The component re-applies passengers right after.
          const keepSelected = !!entry && seat.status === ENTITY_STATUS_MAP.selected;

          return {
            ...seat,
            status: keepSelected ? ENTITY_STATUS_MAP.selected : ENTITY_STATUS_MAP.available,
            price: hasCurrency ? price : undefined,
            priceValue: price ?? 0,
            currency,
            additionalProps,
            passenger: entry ? seat.passenger : null,
            // When no valid availability colour is set, keep the seat's own
            // colour (e.g. score-based tint or per-seat API colour).
            color: isValidColor(color) ? color : (seat.originalColor ?? seat.color),
            // React parity (service.js:100-103) — each availability pass
            // replaces the seat's whitelist outright: entry first, wildcard
            // second, then the `['ADT','CHD','INF']` default. The earlier
            // "keep seat.passengerTypes when truthy" branch made the field
            // stick after the first SET AVAILABILITY: a second call with a
            // tighter `onlyForPassengerType` left the seat with the loose
            // prior list, so restriction text and Select-disabled gating
            // both went stale. Stay flat — wrapping in another array is the
            // separate bug locked down by the spec just below this code.
            passengerTypes: source.onlyForPassengerType || wildcard?.onlyForPassengerType || ['ADT', 'CHD', 'INF'],
          };
        }),
      })),
    }));
  }

  /**
   * React parity (service.js:140-167): a listed seat that is available or
   * selected becomes selected; an unavailable one is left as it is (the
   * passenger loses that seat in the component); a selected seat nobody
   * holds any more becomes available. An empty list frees every selected
   * seat. Label match stays case-insensitive.
   */
  setPassengersHandler(content: IDeckData[], passengers: IPassenger[]): IDeckData[] {
    const passengerMap = new Map<string, IPassenger>();
    for (const p of passengers ?? []) {
      if (p.seat?.seatLabel) {
        passengerMap.set(p.seat.seatLabel.toUpperCase(), p);
      }
    }

    return content.map(deck => ({
      ...deck,
      rows: deck.rows.map(row => ({
        ...row,
        seats: row.seats.map(seat => {
          if (seat.type !== ENTITY_TYPE_MAP.seat || !seat.number) return seat;

          const passenger = passengerMap.get(seat.number.toUpperCase());
          if (!passenger) {
            if (seat.status !== ENTITY_STATUS_MAP.selected) return seat;
            return { ...seat, status: ENTITY_STATUS_MAP.available, passenger: null };
          }
          if (seat.status === ENTITY_STATUS_MAP.unavailable) return seat;

          return { ...seat, status: ENTITY_STATUS_MAP.selected, passenger };
        }),
      })),
    }));
  }

  selectSeatHandler(
    content: IDeckData[],
    seat: ISeatData,
    passengers: IPassenger[],
    currencySign?: string
  ): { data: IDeckData[]; passengers: IPassenger[] } {
    const nextPassenger = this.getNextPassenger(passengers);
    if (!nextPassenger || !seat.number) return { data: content, passengers };

    // React parity (service.js:44-63): `passenger.seat` must mirror the
    // emitted seat shape — formatted `price` string, raw `priceValue`,
    // `currency` and `seatLabel`. React reaches this shape because its
    // `setAvailabilityHandler` already rewrites `seat.price` to a string
    // and stashes `priceValue`/`currency`. Angular keeps the internal
    // `seat.price` numeric, so the handler promotes the numeric price into
    // the public payload right here.
    const updatedPassengers = passengers.map(p =>
      p.id === nextPassenger.id ? { ...p, seat: buildPassengerSeat(seat, currencySign) } : p
    );

    const data = content.map(deck => ({
      ...deck,
      rows: deck.rows.map(row => ({
        ...row,
        seats: row.seats.map(s =>
          s.number === seat.number ? { ...s, status: ENTITY_STATUS_MAP.selected, passenger: { ...nextPassenger } } : s
        ),
      })),
    }));

    return { data, passengers: updatedPassengers };
  }

  unselectSeatHandler(
    content: IDeckData[],
    seat: ISeatData,
    passengers: IPassenger[]
  ): { data: IDeckData[]; passengers: IPassenger[] } {
    const updatedPassengers = passengers.map(p => {
      if (p.seat?.seatLabel === seat.number) return { ...p, seat: null };
      return p;
    });

    const data = content.map(deck => ({
      ...deck,
      rows: deck.rows.map(row => ({
        ...row,
        seats: row.seats.map(s => {
          if (s.number !== seat.number) return s;
          return { ...s, status: ENTITY_STATUS_MAP.available, passenger: null };
        }),
      })),
    }));

    return { data, passengers: updatedPassengers };
  }

  getNextPassenger(passengers: IPassenger[]): IPassenger | null {
    // React parity (SeatMap/service.js:198): readOnly passengers never bid for
    // the next free seat — they're considered terminally placed.
    return passengers.find(p => !p.seat?.seatLabel && !p.readOnly) ?? null;
  }

  addAbbrToPassengers(passengers: IPassenger[] | undefined): IPassenger[] {
    if (!passengers?.length) return [];
    return passengers.map((p, index) => ({
      ...p,
      abbr: getPassengerAbbr(p.passengerLabel, index + 1),
    }));
  }

  calculateTooltipData(
    seat: ISeatData,
    seatElement: HTMLElement,
    mapElement: HTMLElement,
    nextPassenger: IPassenger | null,
    lang: string,
    isHorizontal = false
  ): ITooltipData {
    const seatRect = seatElement.getBoundingClientRect();
    const mapRect = mapElement.getBoundingClientRect();

    // Determine whether to open tooltip above or below the seat.
    // Use the seat's position in the browser viewport (not the map container)
    // so scrolling the page is accounted for. Both axes use SCREEN coords, so
    // this works in horizontal mode too (the seat is inside the rotated rotor,
    // but the tooltip is anchored in the un-rotated container).
    const viewportHeight = window.innerHeight;
    const openBelow = seatRect.top < viewportHeight * 0.35;

    const gap = 12;
    let top: number;
    if (openBelow) {
      // Position below: top = seat bottom edge + gap (relative to map, accounting for scroll)
      top = seatRect.bottom - mapRect.top + mapElement.scrollTop + gap;
    } else {
      // Position above: bottom edge of tooltip aligns just above the seat
      // CSS transform: translateY(-100%) moves tooltip up by its own height
      top = seatRect.top - mapRect.top + mapElement.scrollTop - gap;
    }

    // Seat centre, relative to the map container's left edge.
    const seatCenterLeft = seatRect.left - mapRect.left + seatRect.width / 2;

    if (isHorizontal) {
      // The rotated cabin is very wide, so anchor the tooltip at the seat's
      // x (explicit `left`) instead of the vertical `left: 8px` + arrow. The
      // tooltip lives outside the rotor, so screen-space coords place it
      // correctly and upright. `--horizontal` CSS frees the `right` constraint.
      // The built-in tooltip measures itself and places itself beside the seat
      // (see JetsTooltipComponent), so pass the seat box and the map height.
      // Like the React lib, it prefers the left side when the seat is in the
      // right half of the element around the map (the map box as a fallback).
      const outerRect = mapElement.closest('sm-jets-seat-map')?.parentElement?.getBoundingClientRect();
      const refRect = outerRect?.width ? outerRect : mapRect;
      const seatTop = seatRect.top - mapRect.top + mapElement.scrollTop;
      return {
        seat,
        top,
        left: seatCenterLeft,
        nextPassenger,
        lang: lang as any,
        openBelow,
        horizontal: true,
        seatBox: {
          left: seatRect.left - mapRect.left,
          right: seatRect.right - mapRect.left,
          top: seatTop,
          bottom: seatTop + seatRect.height,
        },
        mapHeight: mapRect.height,
        preferLeft: seatRect.left > refRect.left + refRect.width / 2,
      };
    }

    // The tooltip has CSS `left: 8px`, so subtract that offset for the arrow.
    const arrowLeft = seatCenterLeft - 8;

    return { seat, top, left: arrowLeft, nextPassenger, lang: lang as any, openBelow };
  }

  collectAvailableSeats(content: IDeckData[]): ISeatData[] {
    const seats: ISeatData[] = [];
    for (const deck of content) {
      for (const row of deck.rows) {
        for (const seat of row.seats) {
          if (seat.type === ENTITY_TYPE_MAP.seat && seat.status === ENTITY_STATUS_MAP.available) {
            seats.push(seat);
          }
        }
      }
    }
    return seats;
  }

  collectAllSeats(content: IDeckData[]): ISeatData[] {
    const seats: ISeatData[] = [];
    for (const deck of content) {
      for (const row of deck.rows) {
        for (const seat of row.seats) {
          if (seat.type === ENTITY_TYPE_MAP.seat) {
            seats.push(seat);
          }
        }
      }
    }
    return seats;
  }

  getDeckIndexBySeatLabel(content: IDeckData[], seatLabel: string): number {
    const label = seatLabel.toUpperCase();
    for (let i = 0; i < content.length; i++) {
      for (const row of content[i].rows) {
        if (row.seats.some(s => s.number?.toUpperCase() === label)) return i;
      }
    }
    return 0;
  }

  /**
   * Split the availability-provided labels into seats that actually exist in
   * the rendered decks and seats that do not. Mirrors React's
   * `compareWithDecksSeatsInfo` and powers the `availabilityApplied` event.
   */
  compareWithDecksSeatsInfo(seatLabels: string[], decks: IDeckData[]): IExistingSeatsLabelsInfo {
    const result: IExistingSeatsLabelsInfo = { existingSeatLabels: [], nonExistingSeatLabels: [] };
    if (!seatLabels?.length || !decks?.length) return result;

    const knownLabels = new Set<string>();
    for (const deck of decks) {
      for (const row of deck.rows ?? []) {
        for (const seat of row.seats ?? []) {
          if (seat.type === ENTITY_TYPE_MAP.seat && seat.number) {
            knownLabels.add(seat.number.toUpperCase());
          }
        }
      }
    }

    for (const raw of seatLabels) {
      const label = String(raw).toUpperCase();
      if (knownLabels.has(label)) {
        result.existingSeatLabels.push(label);
      } else {
        result.nonExistingSeatLabels.push(label);
      }
    }

    return result;
  }
}
