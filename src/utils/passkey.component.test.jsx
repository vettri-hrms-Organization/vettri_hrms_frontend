import { afterEach, describe, expect, it, vi } from 'vitest';
import { passkeysApi } from '../api/endpoints/attendance';
import { creationOptionsFromServer, credentialToJson, passkeyErrorMessage, signCheckIn } from './passkey';

const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const bytesOf = (buffer) => Array.from(new Uint8Array(buffer));

afterEach(() => vi.restoreAllMocks());

describe('passkey helpers', () => {
  it('turns the server options into the byte arrays the browser needs', () => {
    const options = creationOptionsFromServer(JSON.stringify({
      publicKey: {
        rp: { id: 'app.vettrihrms.in', name: 'Vettri HRMS' },
        user: { id: b64([9, 8, 7]), name: 'a@b.c', displayName: 'A' },
        challenge: b64([1, 2, 255]),
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        excludeCredentials: [{ type: 'public-key', id: b64([5]) }],
      },
    }));
    expect(bytesOf(options.challenge)).toEqual([1, 2, 255]);
    expect(bytesOf(options.user.id)).toEqual([9, 8, 7]);
    expect(bytesOf(options.excludeCredentials[0].id)).toEqual([5]);
  });

  it('sends only the fields the server reads, base64url encoded', () => {
    const buf = (arr) => new Uint8Array(arr).buffer;
    const json = JSON.parse(credentialToJson({
      type: 'public-key',
      id: 'AQI',
      rawId: buf([1, 2]),
      response: { clientDataJSON: buf([123]), authenticatorData: buf([4]), signature: buf([251, 255]), userHandle: buf([7]) },
      getClientExtensionResults: () => ({}),
    }));
    expect(json).toEqual({
      type: 'public-key', id: 'AQI', rawId: 'AQI',
      response: { clientDataJSON: 'ew', authenticatorData: 'BA', signature: '-_8', userHandle: 'Bw' },
      clientExtensionResults: {},
    });
  });

  it('uses a prefetched challenge so the fingerprint prompt opens straight from the tap', async () => {
    const fetchSpy = vi.spyOn(passkeysApi, 'checkInOptions');
    const buf = (arr) => new Uint8Array(arr).buffer;
    const get = vi.fn().mockResolvedValue({
      type: 'public-key', id: 'AQ', rawId: buf([1]),
      response: { clientDataJSON: buf([1]), authenticatorData: buf([2]), signature: buf([3]) },
    });
    Object.defineProperty(navigator, 'credentials', { value: { get, create: vi.fn() }, configurable: true });

    const prefetched = { requestId: 'r-1', fetchedAt: Date.now(), options: JSON.stringify({ publicKey: { challenge: b64([1]), allowCredentials: [] } }) };
    const signed = await signCheckIn(prefetched);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(signed.passkeyRequestId).toBe('r-1');
    expect(JSON.parse(signed.passkeyResponse).response.signature).toBe('Aw');
  });

  it('explains every failure in plain words', () => {
    expect(passkeyErrorMessage({ name: 'NotAllowedError' })).toMatch(/cancelled/);
    expect(passkeyErrorMessage({ response: { data: { message: 'PASSKEY_NOT_REGISTERED' } } })).toMatch(/Register this phone/);
    expect(passkeyErrorMessage({ response: { data: { message: 'OFFICE_NETWORK_REQUIRED' } } })).toMatch(/office Wi-Fi/);
    expect(passkeyErrorMessage({ response: { data: { message: 'OUTSIDE_GEOFENCE' } } })).toBeNull();
  });
});
