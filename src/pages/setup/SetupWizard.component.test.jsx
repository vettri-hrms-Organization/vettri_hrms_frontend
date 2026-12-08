import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SetupWizard, { stepStatus } from './SetupWizard.jsx';
import { departmentsApi, designationsApi } from '../../api/endpoints/organization';

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 1, companyName: 'Xenon Software', roles: ['COMPANY_ADMIN'] } }) }));
vi.mock('../../components/ui/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

const step = (key, done, required) => ({ key, title: key, detail: '', done, link: '/', required });
let setupData = {
  visible: true,
  steps: [
    step('company', true, true), step('departments', false, true), step('designations', false, true),
    step('locations', false, true), step('team', false, true), step('leave', true, false), step('holidays', false, false),
    step('employees', false, false),
  ],
};

vi.mock('../../api/endpoints/home', () => ({
  homeApi: {
    setup: vi.fn(() => Promise.resolve(setupData)),
    onboarding: vi.fn(() => Promise.resolve({ admin: true, industry: 'IT / Software', companySize: '11-50' })),
  },
  startProductTour: vi.fn(),
}));
vi.mock('../../api/endpoints/attendance', () => ({ attendanceApi: { officeLocations: vi.fn(() => Promise.resolve([])) } }));
vi.mock('../../api/endpoints/shifts',() => ({ shiftsApi: { list: vi.fn(() => Promise.resolve([])) } }));
vi.mock('../../api/endpoints/organization', () => ({
  departmentsApi: { list: vi.fn(() => Promise.resolve([])), create: vi.fn(() => Promise.resolve({ id: 1 })) },
  designationsApi: { list: vi.fn(() => Promise.resolve([])), create: vi.fn(() => Promise.resolve({ id: 1 })) },
}));

function renderWizard(entry = '/onboarding') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/onboarding" element={<SetupWizard />} />
          <Route path="/dashboard" element={<p>Dashboard page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => cleanup());

describe('stepStatus', () => {
  it('combines server checklist keys and marks required steps', () => {
    const status = stepStatus(setupData, false);
    expect(status.find((s) => s.key === 'company')).toEqual({ key: 'company', done: true, required: true });
    expect(status.find((s) => s.key === 'structure')).toEqual({ key: 'structure', done: false, required: true });
    expect(status.find((s) => s.key === 'holidays').required).toBe(false);
    expect(status.find((s) => s.key === 'workweek').done).toBe(false);
    expect(stepStatus(setupData, true).find((s) => s.key === 'workweek').done).toBe(true);
  });
});

describe('SetupWizard', () => {
  it('opens on the first unfinished step with industry suggestions already ticked', async () => {
    renderWizard();
    expect(await screen.findByRole('heading', { name: 'Departments & job titles' })).toBeTruthy();
    expect(screen.getByText(/Step 2 of 7/)).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Engineering', pressed: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Software Engineer', pressed: true })).toBeTruthy();
  });

  it('"Save & continue" creates the picked departments and titles, then moves to the next step', async () => {
    renderWizard();
    await screen.findByRole('button', { name: 'Engineering', pressed: true });
    await userEvent.click(screen.getByRole('button', { name: 'Engineering' })); // untick one
    await userEvent.click(screen.getByRole('button', { name: 'Save & continue' }));

    // ~20 sequential creates: allow for a slow CI machine.
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Office location' })).toBeTruthy(), { timeout: 5000 });
    const created = departmentsApi.create.mock.calls.map(([payload]) => payload.name);
    expect(created).toContain('Human Resources');
    expect(created).not.toContain('Engineering');
    expect(departmentsApi.create.mock.calls.every(([payload]) => payload.code)).toBe(true);
    expect(designationsApi.create).toHaveBeenCalled();
  });

  it('can jump straight to the finish screen and offers the tour', async () => {
    renderWizard('/onboarding?step=done');
    expect(await screen.findByRole('heading', { name: 'Almost there' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Take the 1-minute tour/ })).toBeTruthy();
  });
});
