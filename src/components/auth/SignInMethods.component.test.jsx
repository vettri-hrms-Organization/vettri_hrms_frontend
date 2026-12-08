import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { RecentSignIns, SignInMethods } from './SignInMethods';

vi.mock('../../api/endpoints/attendance', () => ({
  passkeysApi: {
    status: async () => ({ required: false, registered: true, devices: [{ id: 7, label: 'Android phone', createdAt: '2026-12-07T10:00:00' }] }),
    remove: async () => {},
  },
}));
vi.mock('../../api/endpoints/auth', () => ({
  authApi: {
    mfaStatus: async () => ({ enabled: true, totpEnabled: true, emailOtpEnabled: false }),
    signIns: async () => ([
      { at: '2026-12-07T09:30:00', success: true, ipAddress: '49.36.12.7', device: 'Chrome on Android', detail: null },
      { at: '2026-12-06T22:10:00', success: false, ipAddress: '185.1.1.1', device: 'Firefox on Windows', detail: 'Wrong password' },
    ]),
  },
}));
vi.mock('../ui/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 3, passkeyEnrollmentRequired: false }, refreshUser: async () => {} }) }));

function renderWithClient(ui) {
  return render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider></MemoryRouter>);
}

afterEach(() => cleanup());

describe('SignInMethods', () => {
  it('shows each method with its state and opens the device list', async () => {
    renderWithClient(<SignInMethods />);
    expect(await screen.findByText(/On for 1 device/)).toBeTruthy();
    expect(await screen.findByText(/authenticator app/)).toBeTruthy();
    expect(screen.getByText('Password')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: /Manage/, expanded: false }));
    expect(await screen.findByText('Android phone')).toBeTruthy();
  });
});

describe('RecentSignIns', () => {
  it('lists successful and failed attempts with the device in plain words', async () => {
    renderWithClient(<RecentSignIns />);
    expect(await screen.findByText('Signed in')).toBeTruthy();
    expect(screen.getByText('Wrong password')).toBeTruthy();
    expect(screen.getByText(/Firefox on Windows · 185.1.1.1/)).toBeTruthy();
  });
});
