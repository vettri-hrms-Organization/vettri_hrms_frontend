import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProductTour from './ProductTour.jsx';
import { homeApi, startProductTour } from '../../api/endpoints/home';

vi.mock('../../api/endpoints/home', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, homeApi: { ...actual.homeApi, setTourCompleted: vi.fn(() => Promise.resolve({ tourCompleted: true })) } };
});

const STOPS = [
  { target: '#one', title: 'First stop', body: 'Body one' },
  { target: '#missing', title: 'Missing stop', body: 'Never shown' },
  { target: '#two', title: 'Second stop', body: 'Body two' },
];

// jsdom has no layout, so give the targets a size.
function addTarget(id) {
  const el = document.createElement('button');
  el.id = id;
  el.getBoundingClientRect = () => ({ top: 10, left: 10, right: 110, bottom: 40, width: 100, height: 30, x: 10, y: 10 });
  document.body.appendChild(el);
}

function renderTour() {
  const client = new QueryClient();
  return render(<QueryClientProvider client={client}><ProductTour stops={STOPS} /></QueryClientProvider>);
}

beforeEach(() => { addTarget('one'); addTarget('two'); });
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

describe('ProductTour', () => {
  it('starts on the tour event, skips stops whose element is missing, and saves completion', async () => {
    renderTour();
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => startProductTour());

    expect(screen.getByRole('dialog', { name: 'First stop' })).toBeTruthy();
    expect(screen.getByText('1 / 2')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(screen.getByRole('dialog', { name: 'Second stop' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(homeApi.setTourCompleted).toHaveBeenCalledWith(true);
  });

  it('closes with Escape or Skip tour', async () => {
    renderTour();
    act(() => startProductTour());
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => startProductTour());
    await userEvent.click(screen.getByRole('button', { name: 'Skip tour' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
