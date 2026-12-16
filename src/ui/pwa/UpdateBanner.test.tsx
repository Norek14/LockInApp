// @vitest-environment jsdom
import '../../test/dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { UpdateBanner } from './UpdateBanner';

describe('UpdateBanner', () => {
  it('pokazuje „Dostępna aktualizacja” i odświeża po kliknięciu', async () => {
    const onUpdate = vi.fn();
    render(<UpdateBanner onUpdate={onUpdate} onDismiss={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent('Dostępna aktualizacja');
    await userEvent.click(screen.getByRole('button', { name: 'Odśwież' }));
    expect(onUpdate).toHaveBeenCalledOnce();
  });

  it('pozwala odłożyć aktualizację', async () => {
    const onDismiss = vi.fn();
    render(<UpdateBanner onUpdate={vi.fn()} onDismiss={onDismiss} />);

    await userEvent.click(screen.getByRole('button', { name: 'Później' }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
