import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Login from './Login.jsx';

const mocks = vi.hoisted(() => ({
  authApi: { sendMfaEmailCode: vi.fn(), passkeyOptions: vi.fn() },
  auth: null,
}));

vi.mock('../api/endpoints/auth', () => ({ authApi: mocks.authApi }));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => mocks.auth }));

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<div>dashboard page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Login / sign in with fingerprint or face', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // A browser with passkey support.
    window.PublicKeyCredential = function PublicKeyCredential() {};
    Object.defineProperty(navigator, 'credentials', { value: { create: vi.fn(), get: vi.fn() }, configurable: true });
    mocks.authApi.passkeyOptions.mockResolvedValue({ requestId: 'r-1', options: '{"publicKey":{"challenge":"AQ"}}' });
    mocks.auth = { user: null, isAuthenticated: false, isLoading: false, login: vi.fn(), verifyMfa: vi.fn(), loginWithPasskey: vi.fn() };
  });
  afterEach(() => {
    cleanup();
    delete window.PublicKeyCredential;
  });

  it('signs in without a password and passes the challenge fetched before the tap', async () => {
    mocks.auth.loginWithPasskey.mockResolvedValue({ id: 1 });
    renderLogin();
    expect(screen.getByText('or use your password')).toBeTruthy();
    await vi.waitFor(() => expect(mocks.authApi.passkeyOptions).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));

    fireEvent.click(screen.getByRole('button', { name: /sign in with fingerprint \/ face/i }));

    expect(await screen.findByText('dashboard page')).toBeTruthy();
    expect(mocks.auth.loginWithPasskey.mock.calls[0][0]).toMatchObject({ requestId: 'r-1' });
    expect(mocks.auth.login).not.toHaveBeenCalled();
  });

  it('explains a cancelled prompt and keeps the password form available', async () => {
    const cancelled = new Error('cancelled');
    cancelled.name = 'NotAllowedError';
    mocks.auth.loginWithPasskey.mockRejectedValue(cancelled);
    renderLogin();

    fireEvent.click(screen.getByRole('button', { name: /sign in with fingerprint \/ face/i }));

    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringMatching(/cancelled, or this device has no saved sign-in/));
    expect(screen.getByLabelText(/^password$/i)).toBeTruthy();
  });
});
