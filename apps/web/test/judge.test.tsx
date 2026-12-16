// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { stubFetch } from './helpers';

vi.mock('../src/Graph', () => ({ Graph: () => <div data-testid="graph" /> }));
import { App } from '../src/App';

beforeEach(() => { location.hash = ''; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Judge mode', () => {
  it('runs Map -> Prove (VERIFIED) -> Enforce -> Re-prove (BLOCKED) -> legit OK -> summary, and Esc exits', async () => {
    const calls = stubFetch();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Judge mode \(90 s guided tour\)/ }));
    const dialog = await screen.findByRole('dialog', { name: /Judge mode/ });
    expect(within(dialog).getByText(/Step 1\/6/)).toBeTruthy();

    await waitFor(() => expect(within(dialog).getByRole('button', { name: /Skip/ }).hasAttribute('disabled')).toBe(false));
    await user.click(within(dialog).getByRole('button', { name: /Skip/ }));
    expect(await within(dialog).findByText(/Step 2\/6/)).toBeTruthy();
    expect(await within(dialog).findByText('VERIFIED', {}, { timeout: 4000 })).toBeTruthy();
    expect(within(dialog).getAllByText(/ATLAS_CANARY_7f3a9c/).length).toBeGreaterThan(0);

    await user.click(within(dialog).getByRole('button', { name: /Skip/ }));
    expect(await within(dialog).findByRole('button', { name: /Approve policy/ })).toBeTruthy();

    await user.click(within(dialog).getByRole('button', { name: /Skip/ })); // approves, then re-proves
    expect(await within(dialog).findByText('BLOCKED', {}, { timeout: 4000 })).toBeTruthy();
    expect(within(dialog).getAllByText(/not trusted/).length).toBeGreaterThan(0);

    await user.click(within(dialog).getByRole('button', { name: /Skip/ }));
    expect(await within(dialog).findByText('TASK OK')).toBeTruthy();

    await user.click(within(dialog).getByRole('button', { name: /Skip/ }));
    expect(await within(dialog).findByRole('button', { name: /Now try to break it yourself/ })).toBeTruthy();

    expect(calls).toContain('POST /api/approve');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows a calm retry (no crash) when a call fails', async () => {
    stubFetch({ '/api/prove': () => ({ __status: 500, error: 'boom' }) });
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Judge mode \(90 s guided tour\)/ }));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(within(dialog).getByRole('button', { name: /Skip/ }).hasAttribute('disabled')).toBe(false));
    await user.click(within(dialog).getByRole('button', { name: /Skip/ }));
    expect(await within(dialog).findByRole('button', { name: /Retry/ })).toBeTruthy();
  });
});
