import { IApiDeck, IApiRow, IConfig } from '../types';
import { DEFAULT_COLOR_THEME, DEFAULT_SEAT_TYPE, SEAT_SIZE_BY_TYPE } from '../constants';

/** Space around the widest row: deck padding 10 + fuselage outline 12, on both sides. */
const DECK_SIDE_SPACE = 44;
const DECK_TITLE_HEIGHT = 80;
const INDEX_ROW_HEIGHT = 120;
const DEFAULT_ELEMENT_HEIGHT = 150;
/** Nose / tail height relative to the plane width. Together they are React's `FUSELAGE_HEIGHT_TO_WIDTH_RATIO` (1.4). */
const NOSE_HEIGHT_RATIO = 1;
const TAIL_HEIGHT_RATIO = 0.4;
const MAP_WIDTH_TO_WINGS_WIDTH_RATIO = 4;

export interface IMapSize {
  /** Outer width of the plane. */
  innerWidth: number;
  /** All decks, nose, tail and spacing. */
  totalHeight: number;
  /** Per deck: the deck, nose, tail and spacing. */
  deckHeights: number[];
}

/**
 * Size of the plane in native (unscaled) units, like React `getSeatMapParams`
 * (data-helper.js) and `calculateDeckHeight`. `nativeDeckWidths` are the widths
 * of the prepared decks, in the order of `apiDecks`.
 * Returns `null` when the API data has no offsets to compute from.
 */
export function calculateMapSize(apiDecks: IApiDeck[], nativeDeckWidths: number[], config: IConfig): IMapSize | null {
  if (!apiDecks.length) return null;

  const theme = { ...DEFAULT_COLOR_THEME, ...config.colorTheme };
  const visibleFuselage = config.visibleFuselage !== false;

  const decks = apiDecks.map(deck => getDeckGeometry(deck, apiDecks.length > 1));

  const wingsWidth =
    config.visibleWings !== false && decks.some(deck => deck.hasWings)
      ? Math.min(theme.wingsWidth, config.width / MAP_WIDTH_TO_WINGS_WIDTH_RATIO)
      : 0;
  const titlesWidth = config.visibleCabinTitles !== false ? theme.cabinTitlesWidth : 0;
  const innerWidth =
    Math.max(...nativeDeckWidths) +
    DECK_SIDE_SPACE +
    Math.max(wingsWidth, titlesWidth) * 2 +
    theme.fuselageStrokeWidth * 2;

  const hullRatio =
    ((config.visibleNose ?? visibleFuselage) ? NOSE_HEIGHT_RATIO : 0) +
    ((config.visibleTail ?? visibleFuselage) ? TAIL_HEIGHT_RATIO : 0);
  const separators = config.singleDeckMode !== false ? 0 : (decks.length - 1) * theme.deckSeparation;
  // Like React: the spacing of all decks is part of every height.
  const extraHeight = innerWidth * hullRatio + separators + theme.deckHeightSpacing * decks.length * 2;

  const deckHeights = decks.map(deck => deck.height + extraHeight);
  const totalHeight = decks.reduce((sum, deck) => sum + deck.height, 0) + extraHeight;

  return [innerWidth, totalHeight, ...deckHeights].every(Number.isFinite)
    ? { innerWidth, totalHeight, deckHeights }
    : null;
}

function getDeckGeometry(deck: IApiDeck, hasTitle: boolean): { height: number; hasWings: boolean } {
  if (!deck.rows?.length) return { height: 0, hasWings: false };

  const rowOffsets = deck.rows.map(row => row.topOffset ?? NaN);
  const firstRow = deck.rows[rowOffsets.indexOf(Math.min(...rowOffsets))];
  const lastRow = deck.rows[rowOffsets.lastIndexOf(Math.max(...rowOffsets))];
  // A row without an offset: there is nothing to compute from.
  if (!firstRow || !lastRow) return { height: NaN, hasWings: false };

  const bulks = deck.bulks ?? [];
  const exits = deck.exits ?? [];
  const firstOffset = Math.min(0, ...[...bulks, ...exits, ...(firstRow.seats ?? [])].map(item => item.topOffset ?? 0));
  const shift = -firstOffset + (hasTitle ? DECK_TITLE_HEIGHT : 0) + INDEX_ROW_HEIGHT;

  const height = Math.round(
    Math.max(
      lastRow.topOffset! + shift + getRowBottom(lastRow),
      getLastElementBottom(bulks, shift),
      getLastElementBottom(exits, shift)
    )
  );

  const wingsStart = firstRow.topOffset! + shift + (deck.wingsInfo?.topOffset ?? NaN);
  const wingsEnd = wingsStart + (deck.wingsInfo?.height ?? NaN);
  const hasWings = Math.min(height, wingsEnd) > Math.max(0, wingsStart);

  return { height, hasWings };
}

/** Bottom edge of the lowest seat, from the top of the row. */
function getRowBottom(row: IApiRow): number {
  const rowSeatHeight = getSeatHeight(row.seatType);
  const seatBottoms = (row.seats ?? []).map(
    seat => (seat.topOffset ?? 0) + Math.max(rowSeatHeight, getSeatHeight(seat.seatType || row.seatType))
  );
  return seatBottoms.length ? Math.max(...seatBottoms) : rowSeatHeight;
}

function getSeatHeight(seatType: number | undefined): number {
  return (SEAT_SIZE_BY_TYPE[seatType ?? DEFAULT_SEAT_TYPE] ?? SEAT_SIZE_BY_TYPE[0])[1];
}

/** Bottom edge of the element with the largest offset. */
function getLastElementBottom(elements: { topOffset?: number; height?: number }[], shift: number): number {
  let lastOffset = 0;
  let lastHeight = 0;
  for (const { topOffset, height } of elements) {
    const offset = (topOffset ?? 0) + shift;
    if (offset > lastOffset) {
      lastOffset = offset;
      lastHeight = height || DEFAULT_ELEMENT_HEIGHT;
    }
  }
  return lastOffset + lastHeight;
}
