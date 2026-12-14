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

// Texts copied from the React lib (src/common/i18n.languages.js).
const REACT_TEXTS: Record<string, Record<string, string>> = {
  EN: { noFloorStorage: 'No floor storage allowed' },
  RU: { noFloorStorage: 'Хранение на полу запрещено' },
  CN: { noFloorStorage: '禁止在地面存放物品' },
  DE: { noFloorStorage: 'Keine Ablage am Boden erlaubt' },
  FR: { noFloorStorage: 'Rangement au sol non autorisé' },
  'FR-CA': { noFloorStorage: 'Rangement au sol non autorisé' },
  ES: { noFloorStorage: 'No se permite almacenamiento en el suelo' },
  IT: { noFloorStorage: 'Non è consentito riporre bagagli a terra', free: 'gratuito' },
  PT: { noFloorStorage: 'Não é permitido guardar bagagem no chão' },
  'PT-BR': { noFloorStorage: 'Não é permitido guardar bagagem no chão' },
  AR: { noFloorStorage: 'لا يُسمح بوضع الأمتعة على الأرض', free: 'مجانًا' },
  JA: { noFloorStorage: '床への荷物の収納は不可' },
  KO: { noFloorStorage: '바닥에 짐 보관 불가', unavailable: '이용 불가' },
  TR: { noFloorStorage: 'Yere eşya konulmasına izin verilmez', unavailable: 'Uygun değil' },
  NL: { noFloorStorage: 'Opbergen op de vloer niet toegestaan' },
  PL: { noFloorStorage: 'Przechowywanie na podłodze niedozwolone', free: 'bezpłatnie' },
  CS: { noFloorStorage: 'Odkládání na podlahu není povoleno' },
  UK: { noFloorStorage: 'Зберігання на підлозі заборонено' },
  VI: { noFloorStorage: 'Không được để hành lý dưới sàn', unavailable: 'Không khả dụng' },
};

describe('LOCALES_MAP texts', () => {
  it.each(Object.keys(REACT_TEXTS))('should use the React lib texts in %s', lang => {
    for (const [key, text] of Object.entries(REACT_TEXTS[lang])) {
      expect(LOCALES_MAP[lang][key]).toBe(text);
    }
  });
});
