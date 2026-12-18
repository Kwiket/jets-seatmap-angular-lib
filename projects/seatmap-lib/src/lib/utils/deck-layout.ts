import { IDeckData } from '../types';

/** Height of the "Deck: N" title in native units, planes with 2+ decks (React: DEFAULT_DECK_TITLE_HEIGHT). */
export const DECK_TITLE_HEIGHT = 80;

/** Free space above the first element of a deck in native units (React: DEFAULT_INDEX_ROW_HEIGHT). */
const INDEX_ROW_HEIGHT = 120;

/** `colorTheme.deckHeightSpacing` in px, or `null` when it is not a number. `0` stays `0`. */
export function getDeckSpacingPx(deckHeightSpacing: number | undefined, scale: number): number | null {
  return typeof deckHeightSpacing === 'number' ? Math.round(Math.max(0, deckHeightSpacing) * scale) : null;
}

/**
 * Space (px) between the top of the deck body and the first row. Like React's
 * `_getFirstElementDeckOffset`: the highest bulk, exit or first-row seat above
 * the row, plus the index row.
 */
export function getDeckTopPadding(deck: IDeckData): number {
  const elements = [...(deck.extras?.bulks ?? []), ...(deck.extras?.exits ?? []), ...(deck.rows[0]?.seats ?? [])];
  const minOffset = elements.reduce((min, { topOffset }) => Math.min(min, topOffset ?? 0), 0);
  return (INDEX_ROW_HEIGHT - minOffset) * (deck.scale ?? 1);
}
