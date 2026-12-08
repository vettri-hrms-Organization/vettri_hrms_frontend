// Browser side of verified check-in (WebAuthn passkeys). The phone's own fingerprint / face unlock signs a
// one-time challenge from the server; no biometric data leaves the device.
import { passkeysApi } from '../api/endpoints/attendance';
import { authApi } from '../api/endpoints/auth';

export function isPasskeySupported() {
  return typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials?.create;
}

/** True when the device has a built-in fingerprint / face unlock (or screen lock) that can be used. */
export async function hasPlatformAuthenticator() {
  if (!isPasskeySupported() || !window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) return false;
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

function fromB64url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function toB64url(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function creationOptionsFromServer(json) {
  const { publicKey } = typeof json === 'string' ? JSON.parse(json) : json;
  return {
    ...publicKey,
    challenge: fromB64url(publicKey.challenge),
    user: { ...publicKey.user, id: fromB64url(publicKey.user.id) },
    excludeCredentials: (publicKey.excludeCredentials || []).map((c) => ({ ...c, id: fromB64url(c.id) })),
  };
}

export function requestOptionsFromServer(json) {
  const { publicKey } = typeof json === 'string' ? JSON.parse(json) : json;
  return {
    ...publicKey,
    challenge: fromB64url(publicKey.challenge),
    allowCredentials: (publicKey.allowCredentials || []).map((c) => ({ ...c, id: fromB64url(c.id) })),
  };
}

/** Only the fields the server reads, so it works the same on every browser. */
export function credentialToJson(credential) {
  const r = credential.response;
  const response = r.attestationObject
    ? {
      clientDataJSON: toB64url(r.clientDataJSON),
      attestationObject: toB64url(r.attestationObject),
      transports: typeof r.getTransports === 'function' ? r.getTransports() : [],
    }
    : {
      clientDataJSON: toB64url(r.clientDataJSON),
      authenticatorData: toB64url(r.authenticatorData),
      signature: toB64url(r.signature),
      ...(r.userHandle ? { userHandle: toB64url(r.userHandle) } : {}),
    };
  return JSON.stringify({
    type: credential.type,
    id: credential.id,
    rawId: toB64url(credential.rawId),
    response,
    clientExtensionResults: typeof credential.getClientExtensionResults === 'function' ? credential.getClientExtensionResults() : {},
  });
}

/** A readable default name for this device, e.g. "Android phone" or "iPhone". */
export function guessDeviceLabel() {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android phone';
  if (/Mac/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows PC';
  return 'This device';
}

/** Registers this device: the phone asks for fingerprint / face, then the server stores its public key. */
export async function registerThisDevice(label = guessDeviceLabel()) {
  const ceremony = await passkeysApi.registerOptions();
  const credential = await navigator.credentials.create({ publicKey: creationOptionsFromServer(ceremony.options) });
  return passkeysApi.register({ requestId: ceremony.requestId, response: credentialToJson(credential), label });
}

/** Server challenges live 5 minutes; reuse a prefetched one for up to 4. */
const PREFETCH_MAX_AGE_MS = 4 * 60 * 1000;

/** Fetches a check-in challenge ahead of the tap (Safari only shows Face ID / Touch ID straight from a tap). */
export async function prefetchCheckInChallenge() {
  const ceremony = await passkeysApi.checkInOptions();
  return { ...ceremony, fetchedAt: Date.now() };
}

/**
 * Asks the phone to confirm a check-in; returns the two fields to add to the check-in request.
 * Pass a prefetched challenge so the fingerprint / face prompt opens immediately on the tap.
 */
export async function signCheckIn(prefetched) {
  const fresh = prefetched && Date.now() - prefetched.fetchedAt < PREFETCH_MAX_AGE_MS;
  const ceremony = fresh ? prefetched : await passkeysApi.checkInOptions();
  const credential = await navigator.credentials.get({ publicKey: requestOptionsFromServer(ceremony.options) });
  return { passkeyRequestId: ceremony.requestId, passkeyResponse: credentialToJson(credential) };
}

/** Friendly text for browser and server passkey errors; null when the error is something else. */
export function passkeyErrorMessage(error) {
  const code = error?.response?.data?.message || error?.name || '';
  if (code === 'NotAllowedError' || code === 'AbortError') return 'Fingerprint / face check was cancelled or timed out. Tap Check in to try again.';
  if (code === 'InvalidStateError') return 'This device is already registered.';
  if (code === 'NotSupportedError' || code === 'SecurityError') return 'This browser cannot use fingerprint / face unlock here. Use Chrome or Safari on your phone at app.vettrihrms.in.';
  if (code === 'PASSKEY_NOT_REGISTERED' || code === 'PASSKEY_REQUIRED') return 'Your company requires fingerprint / face check-in. Register this phone first (one time).';
  if (code === 'PASSKEY_VERIFICATION_FAILED') return 'Fingerprint / face verification failed. If you changed phones, ask HR to remove the old one and register again.';
  if (code === 'PASSKEY_EXPIRED') return 'The verification took too long. Tap Check in to try again.';
  if (code === 'OFFICE_NETWORK_REQUIRED') return 'Check in from the office Wi-Fi. Your phone is on a different internet connection (mobile data?).';
  return null;
}

/** Challenge for the login page's "Sign in with fingerprint / face", fetched before the tap (see loginWithPasskey). */
export async function prefetchPasskeyLogin() {
  const ceremony = await authApi.passkeyOptions();
  return { ...ceremony, fetchedAt: Date.now() };
}

// ---- "Required for HR & admins" (company policy): ask once per device whether fingerprint / face exists.
let platformCheck = null;

/** Cached: true / false once known. Used to only require registration where it is actually possible. */
export function checkPlatformAuthenticatorOnce() {
  if (!platformCheck) platformCheck = hasPlatformAuthenticator();
  return platformCheck;
}

const DEFER_KEY = 'vettri.passkeySetup.deferred';

/** "Not on this device" for this sign-in only, for when registration keeps failing on a device. */
export function deferPasskeySetup(userId) {
  try { sessionStorage.setItem(DEFER_KEY, String(userId)); } catch { /* storage blocked */ }
}

export function isPasskeySetupDeferred(userId) {
  try { return sessionStorage.getItem(DEFER_KEY) === String(userId); } catch { return false; }
}
