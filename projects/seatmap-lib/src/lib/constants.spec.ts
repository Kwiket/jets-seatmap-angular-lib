import { describe, it, expect } from 'vitest';
import { DEFAULT_SUPPORTED_FEATURES, LOCALES_MAP, SEAT_FEATURES_ICONS } from './constants';

describe('DEFAULT_SUPPORTED_FEATURES', () => {
  it('should list the 40 seat features of the React lib in the same order', () => {
    expect(DEFAULT_SUPPORTED_FEATURES).toEqual([
      'audioVideo',
      'babyBassinet',
      'bassinet',
      'doNotRecline',
      'exitRow',
      'extraLegroom',
      'getColdByExit',
      'invertedSeat',
      'limitedOverheadStorage',
      'limitedRecline',
      'misalignedWindow',
      'narrower',
      'nearGalley',
      'nearLavatory',
      'nearStairs',
      'noFloorStorage',
      'noOverheadStorage',
      'noWindow',
      'personalTvInArmrest',
      'powerPlug',
      'prereclinedSeat',
      'reservedCrewSeat',
      'restrictedLegroom',
      'standardSeat',
      'storageBoxBetweenWall',
      'trayTableInArmrest',
      'usbPlug',
      'usbPowerPlug',
      'wifiEnabled',
      'wingInWindow',
      'extraRoomSideStorage',
      'nearBassinetLocation',
      'noisyPlace',
      'sideArmrestOnDoor',
      'storageBinUnderWindow',
      'extraPrivacy',
      'additionalSpace',
      'additionalStorage',
      'minibar',
      'rowConvertsToBed',
    ]);
    expect(DEFAULT_SUPPORTED_FEATURES).toHaveLength(40);
  });
});

describe('SEAT_FEATURES_ICONS', () => {
  it('should have the same icon keys as the React lib', () => {
    expect(Object.keys(SEAT_FEATURES_ICONS).sort()).toEqual(
      [
        '+',
        '-',
        'wifi',
        'wifi_enabled',
        'wifiEnabled',
        'power',
        'audioVideo',
        'dot',
        'bluetooth',
        'flexible_cabin',
      ].sort()
    );
  });

  it('should use the React lib SVG for flexible_cabin', () => {
    expect(SEAT_FEATURES_ICONS['flexible_cabin']).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 3.5V0L13 5.83333H2.2V3.5H7ZM1 8.16667H11.8V10.5H7V14L1 8.16667Z" fill="#4f6f8f"/></svg>'
    );
  });
});

describe('LOCALES_MAP', () => {
  const REACT_KEYS = [
    'noPassengerToSelect',
    'extraRoomSideStorage',
    'nearBassinetLocation',
    'noisyPlace',
    'sideArmrestOnDoor',
    'storageBinUnderWindow',
    'extraPrivacy',
    'additionalSpace',
    'additionalStorage',
    'minibar',
    'rowConvertsToBed',
    'movedToSeat',
    'seatCleared',
    'skipSeatMap',
    'switchDeck',
    'filterWindow',
    'filterAisle',
    'filterExtraLegroom',
    'filterExitRow',
    'filters',
    'allPositions',
    'allDecks',
    'sortBy',
    'sortByRow',
    'sortByPriceAsc',
    'sortByPriceDesc',
    'viewAsList',
    'viewAsMap',
  ];

  it('should have the 19 languages', () => {
    expect(Object.keys(LOCALES_MAP)).toHaveLength(19);
  });

  it.each(Object.keys(LOCALES_MAP))('should have a text for every React lib key in %s', lang => {
    const missing = REACT_KEYS.filter(key => !LOCALES_MAP[lang][key]);
    expect(missing).toEqual([]);
  });
});
