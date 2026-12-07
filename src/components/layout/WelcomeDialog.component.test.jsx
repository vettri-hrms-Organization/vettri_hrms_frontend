import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WelcomeDialog from './WelcomeDialog.jsx';
import { homeApi } from '../../api/endpoints/home';

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 9, fullName: 'Priya Raman', roles: ['COMPANY_ADMIN'] } }) }));
vi.mock('../../api/endpoints/home', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, homeApi: { ...actual.homeApi, chooseOnboarding: vi.fn((choice) => Promise.resolve({ choice, showWelcome: false })) } };
});

function renderWelcome() {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard" element={<><p>Dashboard page</p><WelcomeDialog /></>} />
          <Route path="/onboarding" element={<p>Setup wizard</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => { cleanup(); try { sessionStorage.clear(); } catch { /* none */ } });

describe('WelcomeDialog', () => {
  it('greets the admin by first name and offers three ways to start', () => {
    renderWelcome();
    expect(screen.getByRole('dialog', { name: 'Welcome to Vettri, Priya!' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Set up my company/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Show me around first/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /explore on my own/ })).toBeTruthy();
  });

  it('"Set up my company" saves the choice and opens the Setup Assistant', async () => {
    renderWelcome();
    await userEvent.click(screen.getByRole('button', { name: /Set up my company/ }));
    expect(homeApi.chooseOnboarding.mock.calls[0][0]).toBe('SETUP');
    expect(screen.getByText('Setup wizard')).toBeTruthy();
  });

  it('closing the popup counts as "explore on my own" so it is not asked again', async () => {
    renderWelcome();
    await userEvent.keyboard('{Escape}');
    expect(homeApi.chooseOnboarding.mock.calls[0][0]).toBe('SKIP');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
