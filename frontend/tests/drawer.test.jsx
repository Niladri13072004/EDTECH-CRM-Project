// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Dashboard } from '../src/App.jsx';
import { api } from '../src/api.js';

vi.mock('../src/api.js', () => ({ api: vi.fn(), jsonBody: JSON.stringify }));
const entry = (id, name) => ({ id, name, email: `${id}@example.test`, phone: '2025550100', userType: 'Parent', category: 'Admission', status: 'New', message: 'Hello there', createdAt: '2026-01-01', notes: [], activities: [], assignedAdminId: null });
const first = entry('one', 'First Person');
const second = entry('two', 'Second Person');
let finish;
beforeEach(() => {
  vi.resetAllMocks();
  api.mockImplementation((path, options) => {
    if (options?.method === 'PATCH') return new Promise((resolve) => { finish = resolve; });
    if (path.startsWith('/inquiries?')) return Promise.resolve({ data: [first, second], meta: { page: 1, pageSize: 20, total: 2, totalPages: 1 } });
    if (path.endsWith('/stats')) return Promise.resolve({ data: { total: 2, new: 2, in_progress: 0, resolved: 0 } });
    if (path.endsWith('/assignable-admins')) return Promise.resolve({ data: [{ id: 'admin', email: 'staff@example.test' }] });
    return Promise.resolve({ data: path.endsWith('/one') ? first : second });
  });
});
afterEach(cleanup);

async function openFirst() {
  const user = userEvent.setup();
  render(<MemoryRouter><Dashboard admin={{ email: 'staff@example.test' }} /></MemoryRouter>);
  await user.click(await screen.findByRole('button', { name: 'Open First Person inquiry' }));
  await user.selectOptions(await screen.findByLabelText(/Assigned to/), 'admin');
  return user;
}

it('refreshes the assignment and activity after saving', async () => {
  await openFirst();
  api.mockImplementationOnce(() => Promise.resolve({ data: { ...first, assignedAdminId: 'admin', assignedAdminEmail: 'staff@example.test', activities: [{ id: 'event', summary: 'Assigned to staff', createdAt: '2026-01-01' }] } }));
  finish({ data: { id: 'one', assignedAdminId: 'admin' } });
  expect(await screen.findByText('Assigned to staff')).toBeTruthy();
  expect(screen.getByLabelText(/Assigned to/).value).toBe('admin');
});

it('does not reopen a drawer closed while saving', async () => {
  const user = await openFirst();
  await user.click(screen.getByRole('button', { name: 'Close inquiry details' }));
  finish({ data: first });
  await waitFor(() => expect(api.mock.calls.filter(([path]) => path === '/inquiries/one').length).toBe(2));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('does not overwrite a different inquiry opened while saving', async () => {
  const user = await openFirst();
  await user.click(screen.getByRole('button', { name: 'Open Second Person inquiry' }));
  await waitFor(() => expect(within(screen.getByRole('dialog')).getByText('Second Person')).toBeTruthy());
  finish({ data: first });
  await waitFor(() => expect(api.mock.calls.filter(([path]) => path === '/inquiries/one').length).toBe(2));
  expect(within(screen.getByRole('dialog')).getByText('Second Person')).toBeTruthy();
});
