import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BreadcrumbProvider } from '../../components/layout/BreadcrumbContext';
import EmployeeProfile from './EmployeeProfile.jsx';
import { ToastProvider } from '../../components/ui/Toast';

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 1, employeeId: 4, roles: ['COMPANY_ADMIN'], permissions: [] }, hasPermission: () => true, hasRole: () => false }),
}));

const employee = {
  id: 4, fullName: 'Take tour', firstName: 'Take', lastName: 'tour', email: 'take@example.com', status: 'ACTIVE',
  employeeCode: 'EMP0004', dateOfJoining: '2026-12-07', employmentType: 'FULL_TIME', directReports: [], phone: null,
};

vi.mock('../../api/endpoints/employees', async (orig) => {
  const actual = await orig();
  return { ...actual, employeesApi: { ...actual.employeesApi, getById: vi.fn(() => Promise.resolve(employee)) } };
});
vi.mock('../../api/endpoints/leave', async (orig) => {
  const actual = await orig();
  return {
    ...actual,
    leaveRequestsApi: {
      ...actual.leaveRequestsApi,
      balance: vi.fn(() => Promise.resolve([
        { leaveTypeId: 1, leaveTypeName: 'Casual Leave', remainingDays: 12, usedDays: 0, allocatedDays: 12, carriedForwardDays: 0 },
        { leaveTypeId: 2, leaveTypeName: 'Earned Leave', remainingDays: 15, usedDays: 0, allocatedDays: 15, carriedForwardDays: 0 },
      ])),
      byEmployee: vi.fn(() => Promise.resolve([])),
    },
  };
});

function renderAt(path) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}><ToastProvider>
        <BreadcrumbProvider>
          <Routes><Route path="/my-profile" element={<EmployeeProfile />} /></Routes>
        </BreadcrumbProvider>
      </ToastProvider></MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => cleanup());

describe('EmployeeProfile smoke', () => {
  it('renders the overview with the contact line', async () => {
    renderAt('/my-profile');
    expect(await screen.findByRole('heading', { name: 'Take tour' })).toBeTruthy();
    expect(screen.getByText('take@example.com', { selector: 'a' })).toBeTruthy();
  });

  it('renders the leave tab summary', async () => {
    renderAt('/my-profile?tab=leave');
    expect(await screen.findByText('Total available')).toBeTruthy();
    expect((await screen.findAllByText('Casual Leave')).length).toBeGreaterThan(0);
  });
});
