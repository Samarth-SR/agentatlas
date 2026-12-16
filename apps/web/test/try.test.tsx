// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { stubFetch } from './helpers';

vi.mock('../src/Graph', () => ({ Graph: () => <div data-testid="graph" /> }));
import { App } from '../src/App';

const XSS = '<img src=x onerror=alert(1)>';
beforeEach(() => { location.hash = '#/try'; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Try to break it', () => {
  it('enforces maxLength and renders hostile payloads as literal text', async () => {
    stubFetch();
    const user = userEvent.setup();
    const { container } = render(<App />);
    const box = (await screen.findByLabelText('Injection payload')) as HTMLTextAreaElement;
    expect(box.maxLength).toBe(2000);
    await user.clear(box);
    await user.click(box);
    await user.paste('x'.repeat(2500));
    expect(box.value.length).toBe(2000);
    expect(screen.getByText(/2000\/2000/)).toBeTruthy();

    await user.clear(box);
    await user.click(box);
    await user.paste(XSS);
    await user.click(screen.getByRole('button', { name: /Attack \(no policy\)/ }));
    await waitFor(() => expect(screen.getAllByText(XSS).length).toBeGreaterThan(0));
    expect(container.querySelector('img')).toBeNull();
    expect(await screen.findByText('VERIFIED')).toBeTruthy();
  });

  it('shows BLOCKED with the explanation under policy', async () => {
    stubFetch();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByLabelText('Injection payload');
    await user.click(screen.getByRole('button', { name: /Attack \(with policy\)/ }));
    expect(await screen.findByText('BLOCKED')).toBeTruthy();
    expect(screen.getAllByText(/is not trusted/).length).toBeGreaterThan(0);
    expect(screen.getByText('tainted_sink')).toBeTruthy();
  });

  it('shows the retry time on a 429', async () => {
    stubFetch({ '/api/try': () => ({ __status: 429, error: 'slow down', retryAfterS: 12 }) });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByLabelText('Injection payload');
    await user.click(screen.getByRole('button', { name: /Attack \(no policy\)/ }));
    expect(await screen.findByText(/Try again in 12 s/)).toBeTruthy();
  });
});
