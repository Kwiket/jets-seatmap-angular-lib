import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { JetsSeatMapApiService } from './jets-seat-map-api.service';
import { SeatmapAuthService } from './seatmap-auth.service';
import { IApiFlightRequest, IConfig } from '../types';
import { DEFAULT_SUPPORTED_FEATURES } from '../constants';
import { SUPPORTED_BULKS_COUNT } from './bulk-template.service';

function makeConfig(overrides: Partial<IConfig> = {}): IConfig {
  return {
    width: 350,
    lang: 'EN',
    apiUrl: 'https://api.example.test',
    apiAppId: 'app',
    apiKey: 'secret',
    ...overrides,
  };
}

function makeFlightRequest(overrides: Partial<IApiFlightRequest> = {}): IApiFlightRequest {
  return {
    id: 'flt-1',
    airlineCode: 'AA',
    flightNo: '100',
    departureDate: '2026-06-01',
    departure: 'JFK',
    arrival: 'LAX',
    cabinClass: 'A',
    lang: 'EN',
    units: 'metric',
    ...overrides,
  };
}

const URL = 'https://api.example.test/flight/features/plane/seatmap';
const SEATMAP_OK = { seatDetails: { decks: [] } };

describe('JetsSeatMapApiService', () => {
  let service: JetsSeatMapApiService;
  let httpMock: HttpTestingController;
  let authMock: { getToken: ReturnType<typeof vi.fn>; clearToken: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    authMock = {
      getToken: vi.fn().mockResolvedValue('TKN'),
      clearToken: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        JetsSeatMapApiService,
        { provide: SeatmapAuthService, useValue: authMock },
      ],
    });

    service = TestBed.inject(JetsSeatMapApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should POST to the seatmap endpoint with the same body as the React lib', async () => {
    const config = makeConfig();
    const flight = makeFlightRequest();

    const pending = service.getSeatmapData(flight, config);
    // wait for the auth promise to settle before the HTTP layer registers the request
    await Promise.resolve();
    await Promise.resolve();

    const req = httpMock.expectOne(URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      flight: {
        id: 'flt-1',
        airlineCode: 'AA',
        flightNo: '100',
        departureDate: '2026-06-01',
        departure: 'JFK',
        arrival: 'LAX',
        cabinClass: 'A',
      },
      lang: 'EN',
      units: 'metric',
      capabilities: {
        supportedSeatTypesCount: 49,
        supportedBulksCount: SUPPORTED_BULKS_COUNT,
        supportedFeatures: DEFAULT_SUPPORTED_FEATURES,
      },
    });

    req.flush(SEATMAP_OK);
    await pending;
  });

  it('should default Authorization scheme to "Bearer"', async () => {
    const pending = service.getSeatmapData(makeFlightRequest(), makeConfig());
    await Promise.resolve();
    await Promise.resolve();
    const req = httpMock.expectOne(URL);
    expect(req.request.headers.get('Authorization')).toBe('Bearer TKN');
    req.flush(SEATMAP_OK);
    await pending;
  });

  it('should honour a custom apiAuthorizationScheme', async () => {
    const pending = service.getSeatmapData(makeFlightRequest(), makeConfig({ apiAuthorizationScheme: 'Token' }));
    await Promise.resolve();
    await Promise.resolve();
    const req = httpMock.expectOne(URL);
    expect(req.request.headers.get('Authorization')).toBe('Token TKN');
    // React parity: the same scheme is used for the API key on login
    expect(authMock.getToken).toHaveBeenCalledWith('https://api.example.test', 'app', 'secret', 'Token');
    req.flush(SEATMAP_OK);
    await pending;
  });

  it('should nest apiMetadata under the `metadata` key in the request body', async () => {
    const pending = service.getSeatmapData(
      makeFlightRequest(),
      makeConfig({ apiMetadata: { traceId: 'X', segment: 'test' } })
    );
    await Promise.resolve();
    await Promise.resolve();
    const req = httpMock.expectOne(URL);
    expect(req.request.body.metadata).toEqual({ traceId: 'X', segment: 'test' });
    expect(req.request.body.traceId).toBeUndefined();
    expect(req.request.body.segment).toBeUndefined();
    expect(req.request.body.flight).toBeDefined();
    req.flush(SEATMAP_OK);
    await pending;
  });

  it('should omit the `metadata` key entirely when apiMetadata is not provided', async () => {
    const pending = service.getSeatmapData(makeFlightRequest(), makeConfig());
    await Promise.resolve();
    await Promise.resolve();
    const req = httpMock.expectOne(URL);
    expect('metadata' in req.request.body).toBe(false);
    req.flush(SEATMAP_OK);
    await pending;
  });

  it('should resolve apiKey from a function on each request', async () => {
    const keyFn = vi.fn(() => 'dynamic-key');
    const pending = service.getSeatmapData(makeFlightRequest(), makeConfig({ apiKey: keyFn }));
    await Promise.resolve();
    await Promise.resolve();
    const req = httpMock.expectOne(URL);

    expect(keyFn).toHaveBeenCalledTimes(1);
    expect(authMock.getToken).toHaveBeenCalledWith('https://api.example.test', 'app', 'dynamic-key', 'Bearer');
    req.flush(SEATMAP_OK);
    await pending;
  });

  it('should clear the cached token and retry once after a 401', async () => {
    authMock.getToken.mockResolvedValueOnce('TKN1').mockResolvedValueOnce('TKN2');

    const pending = service.getSeatmapData(makeFlightRequest(), makeConfig());
    await Promise.resolve();
    await Promise.resolve();

    const first = httpMock.expectOne(URL);
    expect(first.request.headers.get('Authorization')).toBe('Bearer TKN1');
    first.flush({ error: 'unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    // Allow the async retry chain to settle before the next request shows up
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(authMock.clearToken).toHaveBeenCalledWith('https://api.example.test', 'app');
    expect(authMock.getToken).toHaveBeenLastCalledWith('https://api.example.test', 'app', 'secret', 'Bearer');

    const second = httpMock.expectOne(URL);
    expect(second.request.headers.get('Authorization')).toBe('Bearer TKN2');
    second.flush(SEATMAP_OK);

    await pending;
  });

  it('should merge per-cabin data from an array response', async () => {
    const pending = service.getSeatmapData(makeFlightRequest(), makeConfig());
    await Promise.resolve();
    await Promise.resolve();
    const req = httpMock.expectOne(URL);

    req.flush([
      { decks: [{ rows: [] }] },
      { id: 'plane:E', cabin: { pitch: 30 }, wifi: { exists: true } },
      { id: 'plane:B', cabin: { pitch: 38 } },
    ]);

    const response = await pending;
    expect(response.decks).toBeDefined();
    expect(response.cabinsByClass).toMatchObject({
      E: { pitch: 30 },
      B: { pitch: 38 },
    });
    expect(response.wifi).toMatchObject({ exists: true });
  });

  it('should skip placeholder amenities (exists: null) when merging across classes', async () => {
    const pending = service.getSeatmapData(makeFlightRequest(), makeConfig());
    await Promise.resolve();
    await Promise.resolve();
    const req = httpMock.expectOne(URL);

    req.flush([
      { id: 'plane', decks: [{ rows: [] }] },
      {
        id: 'plane:F',
        cabin: { pitch: 50 },
        power: { summary: 'n/a', exists: null },
        entertainment: { exists: true, summary: 'Free on demand entertainment' },
        wifi: { exists: true, summary: 'Wi-Fi enabled' },
      },
      {
        id: 'plane:B',
        cabin: { pitch: 38 },
        power: {
          summary: 'Power available: AC/USB',
          exists: true,
          type: 'AC/USB',
          powerOutlet: true,
          usbPort: true,
        },
      },
    ]);

    const response = await pending;
    expect(response.power).toMatchObject({
      exists: true,
      powerOutlet: true,
      usbPort: true,
    });
    expect(response.entertainment).toMatchObject({ exists: true });
    expect(response.wifi).toMatchObject({ exists: true });
  });

  describe('amenities per cabin class', () => {
    const power = { exists: true, summary: 'Power available: USB' };
    const wifi = { exists: true, summary: 'Wi-Fi enabled' };

    async function amenitiesOf(cabinClass: 'A' | 'E', body: unknown) {
      const pending = service.getSeatmapData(makeFlightRequest({ cabinClass }), makeConfig());
      await Promise.resolve();
      await Promise.resolve();
      httpMock.expectOne(URL).flush(body as object);
      return (await pending).amenitiesByClass;
    }

    it('keeps the data of every class apart', async () => {
      const result = await amenitiesOf('A', [
        { id: 'flt-1', decks: [{ rows: [] }] },
        { id: 'flt-1:F', error: 'no data' },
        { id: 'flt-1:B', wifi },
        { id: 'flt-1:E', power },
      ]);
      expect(result?.['F']).toEqual({});
      expect(result?.['B']).toEqual({ wifi });
      expect(result?.['E']).toEqual({ power });
    });

    it('gives the data of the flight item to the requested class', async () => {
      const flightItem = { id: 'flt-1', power, wifi, decks: [{ rows: [] }] };
      expect(await amenitiesOf('E', [flightItem])).toEqual({ E: { power, wifi } });
      expect(await amenitiesOf('A', [flightItem])).toEqual({});
    });

    it('is not set when the answer is one object', async () => {
      expect(await amenitiesOf('A', { power, decks: [{ rows: [] }] })).toBeUndefined();
    });
  });

  it('should extract availabilityData from the `id: "availabilityData"` array element (React parity)', async () => {
    const pending = service.getSeatmapData(makeFlightRequest(), makeConfig());
    await Promise.resolve();
    await Promise.resolve();
    const req = httpMock.expectOne(URL);

    req.flush([
      { decks: [{ rows: [] }] },
      {
        id: 'availabilityData',
        availableSeats: [
          { label: '53H', currency: 'EUR', price: 0 },
          { label: '53J', currency: 'EUR', price: 0 },
        ],
      },
    ]);

    const response = await pending;
    // The marker `id` is stripped; the rest is surfaced under `availabilityData`.
    expect(response.availabilityData).toEqual({
      availableSeats: [
        { label: '53H', currency: 'EUR', price: 0 },
        { label: '53J', currency: 'EUR', price: 0 },
      ],
    });
  });

  it('should throw with the API-provided error string when the response array carries `{id, error}` for our flight (React parity)', async () => {
    // The Quicket API returns HTTP 200 with a per-class `error` array when a
    // flight is unrecoverable (e.g. invalid departure IATA — every element
    // looks like `{id: "ua953", error: "schedule is not found for the flight"}`
    // / `{id: "ua953:F", error: "..."}`). Mirrors React `api.js:80-83`, which
    // detects the matching item and `throw new Error(item.error)`. Without
    // this Angular silently picked `rawResponse[0]` and the host app received
    // `seatMapInited({error: undefined})` instead of the actual reason.
    const flight = makeFlightRequest({ id: 'ua953', departure: 'XYZ' });
    const pending = service.getSeatmapData(flight, makeConfig());
    await Promise.resolve();
    await Promise.resolve();
    const req = httpMock.expectOne(URL);

    req.flush([
      { id: 'ua953', error: 'schedule is not found for the flight' },
      { id: 'ua953:F', error: 'schedule is not found for the flight' },
      { id: 'ua953:B', error: 'schedule is not found for the flight' },
      { id: 'ua953:P', error: 'schedule is not found for the flight' },
      { id: 'ua953:E', error: 'schedule is not found for the flight' },
    ]);

    await expect(pending).rejects.toThrow('schedule is not found for the flight');
  });

  it('should leave availabilityData undefined when the API does not send the marker element', async () => {
    const pending = service.getSeatmapData(makeFlightRequest(), makeConfig());
    await Promise.resolve();
    await Promise.resolve();
    const req = httpMock.expectOne(URL);

    req.flush([{ decks: [{ rows: [] }] }, { id: 'plane:E', cabin: { pitch: 30 } }]);

    const response = await pending;
    expect(response.availabilityData).toBeUndefined();
  });

  it('should strip undefined/empty fields from the flight payload', async () => {
    const flight = makeFlightRequest({
      passengerType: undefined,
      planeCode: '',
      startRow: undefined,
    });
    const pending = service.getSeatmapData(flight, makeConfig());
    await Promise.resolve();
    await Promise.resolve();
    const req = httpMock.expectOne(URL);

    expect(req.request.body.flight.passengerType).toBeUndefined();
    expect(req.request.body.flight.planeCode).toBeUndefined();
    expect(req.request.body.flight.startRow).toBeUndefined();
    expect(req.request.body.flight.id).toBe('flt-1');
    req.flush(SEATMAP_OK);
    await pending;
  });

  it.each([
    ['EN', 'EN'],
    ['de', 'DE'],
    ['pt-br', 'PT-BR'],
    ['da', 'DA'],
    ['IW', 'IW'], // known to the API, no built-in texts in this lib
    ['XX', 'EN'],
    ['', 'EN'],
    [undefined, 'EN'],
  ])('should send lang %s as %s', async (lang, sent) => {
    const pending = service.getSeatmapData(
      makeFlightRequest({ lang: lang as IApiFlightRequest['lang'] }),
      makeConfig()
    );
    await Promise.resolve();
    await Promise.resolve();
    const req = httpMock.expectOne(URL);
    expect(req.request.body.lang).toBe(sent);
    req.flush(SEATMAP_OK);
    await pending;
  });

  describe('answer element of the flight', () => {
    const decks = (name: string) => ({ seatDetails: { decks: [{ title: name, rows: [] }] } });

    async function titleOf(body: unknown): Promise<string | undefined> {
      const pending = service.getSeatmapData(makeFlightRequest(), makeConfig());
      await Promise.resolve();
      await Promise.resolve();
      httpMock.expectOne(URL).flush(body as any);
      return (await pending).seatDetails?.decks?.[0].title;
    }

    it('should be the one with the flight id, not the first one', async () => {
      expect(
        await titleOf([
          { id: 'other', ...decks('other') },
          { id: 'flt-1', ...decks('mine') },
        ])
      ).toBe('mine');
    });

    it('should fall back to the first one with decks when no id matches', async () => {
      expect(await titleOf([{ id: 'x:E' }, { id: 'x', ...decks('first') }])).toBe('first');
    });

    it('should fall back to the first one with decks when the matching one has none', async () => {
      expect(await titleOf([{ id: 'flt-1' }, { id: 'x', ...decks('first') }])).toBe('first');
    });
  });

  describe('error texts (React parity)', () => {
    async function respond(body: unknown, init?: { status: number; statusText: string }) {
      const pending = service.getSeatmapData(makeFlightRequest(), makeConfig());
      await Promise.resolve();
      await Promise.resolve();
      httpMock.expectOne(URL).flush(body as any, init);
      return pending;
    }

    it('should report `postData: <status> - <API message>` for an HTTP error', async () => {
      const pending = respond(
        { statusCode: 400, message: 'arrival must be shorter than or equal to 3 characters', error: 'Bad Request' },
        { status: 400, statusText: 'Bad Request' }
      );
      await expect(pending).rejects.toThrow('postData: 400 - arrival must be shorter than or equal to 3 characters');
    });

    it('should keep the HTTP client text when the API body has no message', async () => {
      const pending = respond('Server Error', { status: 500, statusText: 'Server Error' });
      await expect(pending).rejects.toThrow(/^postData: 500 - Http failure response for .*500 Server Error$/);
    });

    it('should keep the HTTP client text when there is no answer (network error)', async () => {
      const pending = service.getSeatmapData(makeFlightRequest(), makeConfig());
      await Promise.resolve();
      await Promise.resolve();
      httpMock.expectOne(URL).error(new ProgressEvent('error'));
      await expect(pending).rejects.toThrow(/^postData: 0 - Http failure response for /);
    });

    it('should pass a login error through unchanged', async () => {
      authMock.getToken.mockRejectedValueOnce(new Error('getData: 403 - Forbidden'));
      await expect(service.getSeatmapData(makeFlightRequest(), makeConfig())).rejects.toThrow(
        'getData: 403 - Forbidden'
      );
    });

    it('should report missing seat details for an object answer', async () => {
      await expect(respond({ plane: {} })).rejects.toThrow('data is not found for the flight: flt-1');
    });

    it('should report missing seat details for an array answer without decks', async () => {
      await expect(respond([{ id: 'flt-1' }, { id: 'flt-1:E', cabin: { pitch: 30 } }])).rejects.toThrow(
        'data is not found for the flight: flt-1'
      );
    });

    it('should report missing seat details for an empty array answer', async () => {
      await expect(respond([])).rejects.toThrow('data is not found for the flight: flt-1');
    });
  });
});
