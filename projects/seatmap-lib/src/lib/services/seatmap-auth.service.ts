import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { DEFAULT_AUTHORIZATION_SCHEME } from '../constants';

const JWT_TOKEN_KEY = 'jetsJwtToken';
const TOKEN_EXPIRATION_BUFFER_MS = 300000; // 5 minutes
// Same texts as the React lib (common/localStorage.js)
const ERROR_SAVE_DATA_MESSAGE = 'Error saving data to local storage. Message:';
const ERROR_LOAD_DATA_MESSAGE = 'Error getting data from local storage. Message:';

interface IStoredToken {
  value: string;
  expiresAt: number;
}

@Injectable({ providedIn: 'root' })
export class SeatmapAuthService {
  constructor(private http: HttpClient) {}

  async getToken(
    apiUrl: string,
    apiAppId: string,
    apiKey: string,
    scheme: string = DEFAULT_AUTHORIZATION_SCHEME
  ): Promise<string> {
    const stored = this._getStoredToken(apiUrl, apiAppId);
    if (stored) return stored;

    const resolvedKey = typeof apiKey === 'function' ? (apiKey as () => string)() : apiKey;
    const headers = new HttpHeaders({ Authorization: `${scheme} ${resolvedKey}` });
    let response: { accessToken: string } | null;
    try {
      response = await firstValueFrom(
        this.http.get<{ accessToken: string }>(`${apiUrl}/auth?appId=${apiAppId}`, { headers })
      );
    } catch (err) {
      // Same text as the React lib: `getData: <status> - <API message>`.
      // No API message (no answer, non-JSON body): the HTTP client text instead.
      if (err instanceof HttpErrorResponse) {
        throw new Error(`getData: ${err.status} - ${err.error?.message ?? err.message}`);
      }
      throw err;
    }

    if (!response?.accessToken) {
      throw new Error('Unable to authenticate');
    }

    this._saveToken(apiUrl, apiAppId, response.accessToken);
    return response.accessToken;
  }

  private _getStoredToken(apiUrl: string, apiAppId: string): string | null {
    try {
      const key = this._storageKey(apiUrl, apiAppId);
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const stored: IStoredToken = JSON.parse(raw);
      if (Date.now() >= stored.expiresAt) {
        localStorage.removeItem(key);
        return null;
      }
      return stored.value;
    } catch (err) {
      console.log(ERROR_LOAD_DATA_MESSAGE, err);
      return null;
    }
  }

  private _saveToken(apiUrl: string, apiAppId: string, token: string): void {
    try {
      const { exp } = this._parseJwt(token);
      const expiresAt = exp * 1000 - TOKEN_EXPIRATION_BUFFER_MS;
      this._writeToken(apiUrl, apiAppId, { value: token, expiresAt });
    } catch {
      // If JWT parsing fails, store with 1h TTL fallback
      this._writeToken(apiUrl, apiAppId, { value: token, expiresAt: Date.now() + 3600000 });
    }
  }

  // Storage can throw (private mode, full storage): log like the React lib, the map still loads.
  private _writeToken(apiUrl: string, apiAppId: string, stored: IStoredToken): void {
    try {
      localStorage.setItem(this._storageKey(apiUrl, apiAppId), JSON.stringify(stored));
    } catch (err) {
      console.log(ERROR_SAVE_DATA_MESSAGE, err);
    }
  }

  private _parseJwt(token: string): { exp: number } {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  }

  private _storageKey(apiUrl: string, apiAppId: string): string {
    return `${JWT_TOKEN_KEY}_${apiAppId}`;
  }

  clearToken(apiUrl: string, apiAppId: string): void {
    try {
      localStorage.removeItem(this._storageKey(apiUrl, apiAppId));
    } catch (err) {
      console.log(ERROR_LOAD_DATA_MESSAGE, err);
    }
  }
}
