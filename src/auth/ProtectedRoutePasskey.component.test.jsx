import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProtectedRoute from './ProtectedRoute.jsx';

const state = vi.hoisted(() => ({ capable: true, user: null }));

vi.mock('../utils/passkey', () => ({
  checkPlatformAuthenticatorOnce: () => Promise.resolve(state.capable),
  isPasskeySetupDeferred: (id) => sessionStorage.getItem('deferred') === String(id),
}));
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: state.user, isAuthenticated: true, isLoading: false,
    hasAnyRole: () => true, hasPermission: () => true, hasRole: () => false,
  }),
}));

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<p>Dashboard page</p>} />
          <Route path="/account/security" element={<p>Security page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  sessionStorage.clear();
  state.capable = true;
  state.user = { id: 4, passkeyEnrollmentRequired: true };
});
afterEach(() => cleanup());

describe('ProtectedRoute / fingerprint-face required for HR & admins', () => {
  it('sends an admin without a device to the security page on a device that can register', async () => {
    renderAt('/dashboard');
    expect(await screen.findByText('Security page')).toBeTruthy();
  });

  it('never blocks on a device without fingerprint / face', async () => {
    state.capable = false;
    renderAt('/dashboard');
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText('Dashboard page')).toBeTruthy();
  });

  it('lets the person continue after "Not on this device"', async () => {
    sessionStorage.setItem('deferred', '4');
    renderAt('/dashboard');
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText('Dashboard page')).toBeTruthy();
  });

  it('does nothing when the policy does not apply', async () => {
    state.user = { id: 4, passkeyEnrollmentRequired: false };
    renderAt('/dashboard');
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText('Dashboard page')).toBeTruthy();
  });
});
