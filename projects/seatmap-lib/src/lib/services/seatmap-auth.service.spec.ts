import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SeatmapAuthService } from './seatmap-auth.service';

const API_URL = 'https://api.example.test';
const AUTH_URL = `${API_URL}/auth?appId=app`;

/** Fake JWT that expires in one hour. */
function makeToken(): string {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `header.${payload}.signature`;
}

describe('SeatmapAuthService', () => {
  let service: SeatmapAuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), SeatmapAuthService],
    });
    service = TestBed.inject(SeatmapAuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('should send the key with the default "Bearer" scheme', async () => {
    const token = makeToken();
    const pending = service.getToken(API_URL, 'app', 'fake-key');
    const req = httpMock.expectOne(AUTH_URL);
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('Authorization')).toBe('Bearer fake-key');
    req.flush({ accessToken: token });
    await expect(pending).resolves.toBe(token);
  });

  it('should send the key with a custom scheme (React parity)', async () => {
    const pending = service.getToken(API_URL, 'app', 'fake-key', 'Token');
    const req = httpMock.expectOne(AUTH_URL);
    expect(req.request.headers.get('Authorization')).toBe('Token fake-key');
    req.flush({ accessToken: makeToken() });
    await pending;
  });

  it('should return a stored token without a new login', async () => {
    const token = makeToken();
    const first = service.getToken(API_URL, 'app', 'fake-key');
    httpMock.expectOne(AUTH_URL).flush({ accessToken: token });
    await first;

    await expect(service.getToken(API_URL, 'app', 'fake-key')).resolves.toBe(token);
    httpMock.expectNone(AUTH_URL);
  });

  it('should report "Unable to authenticate" when the answer has no token (React parity)', async () => {
    const pending = service.getToken(API_URL, 'app', 'fake-key');
    httpMock.expectOne(AUTH_URL).flush({});
    await expect(pending).rejects.toThrow(/^Unable to authenticate$/);
  });

  it('should report `getData: <status> - <API message>` for an HTTP error (React parity)', async () => {
    const pending = service.getToken(API_URL, 'app', 'fake-key');
    httpMock.expectOne(AUTH_URL).flush({ message: 'Forbidden resource' }, { status: 403, statusText: 'Forbidden' });
    await expect(pending).rejects.toThrow(/^getData: 403 - Forbidden resource$/);
  });

  it('should keep the HTTP client text when the API body has no message', async () => {
    const pending = service.getToken(API_URL, 'app', 'fake-key');
    httpMock.expectOne(AUTH_URL).flush('Forbidden', { status: 403, statusText: 'Forbidden' });
    await expect(pending).rejects.toThrow(/^getData: 403 - Http failure response for .*403 Forbidden$/);
  });

  describe('storage errors (private mode, full storage)', () => {
    it('should log and still log in when reading the storage throws', async () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
      const token = makeToken();

      const pending = service.getToken(API_URL, 'app', 'fake-key');
      httpMock.expectOne(AUTH_URL).flush({ accessToken: token });

      await expect(pending).resolves.toBe(token);
      expect(log).toHaveBeenCalledWith('Error getting data from local storage. Message:', expect.any(Error));
    });

    it('should log and still return the token when writing the storage throws', async () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
      const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
      const token = makeToken();

      const pending = service.getToken(API_URL, 'app', 'fake-key');
      httpMock.expectOne(AUTH_URL).flush({ accessToken: token });

      await expect(pending).resolves.toBe(token);
      expect(log).toHaveBeenCalledWith('Error saving data to local storage. Message:', expect.any(Error));
    });

    it('should not throw when clearing the token fails', () => {
      vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

      expect(() => service.clearToken(API_URL, 'app')).not.toThrow();
      expect(log).toHaveBeenCalled();
    });
  });
});
