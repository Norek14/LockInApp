// @vitest-environment jsdom
import '../../test/dom';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useToast } from './toast-context';
import {
  TOAST_DURATION_MS,
  ToastProvider,
  UNDO_DURATION_MS,
  UNEXPECTED_ERROR_MESSAGE,
} from './ToastProvider';

function Trigger() {
  const toast = useToast();
  return (
    <button
      type="button"
      onClick={() => {
        toast.showError({ code: 'INVALID_QUANTITY', message: 'Ilość musi być liczbą całkowitą' });
      }}
    >
      zapisz
    </button>
  );
}

const renderWithToasts = () =>
  render(
    <ToastProvider>
      <Trigger />
    </ToastProvider>,
  );

function rejectUnhandled(reason: unknown) {
  act(() => {
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }));
  });
}

describe('toast', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('pokazuje błąd domenowy i pozwala go zamknąć', async () => {
    renderWithToasts();
    await userEvent.click(screen.getByRole('button', { name: 'zapisz' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Ilość musi być liczbą całkowitą');
    await userEvent.click(screen.getByRole('button', { name: 'Zamknij powiadomienie' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('akcja w powiadomieniu: wisi 10 s, kliknięcie wykonuje ją i zamyka powiadomienie', () => {
    vi.useFakeTimers();
    const undo = vi.fn();
    function WithAction() {
      const toast = useToast();
      return (
        <button
          type="button"
          onClick={() => {
            toast.show('Ugotowano', 'success', {
              durationMs: UNDO_DURATION_MS,
              action: { label: 'Cofnij', onClick: undo },
            });
          }}
        >
          gotuj
        </button>
      );
    }
    render(
      <ToastProvider>
        <WithAction />
      </ToastProvider>,
    );
    act(() => {
      screen.getByRole('button', { name: 'gotuj' }).click();
    });
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Ugotowano');

    act(() => {
      screen.getByRole('button', { name: 'Cofnij' }).click();
    });
    expect(undo).toHaveBeenCalledOnce();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    act(() => {
      screen.getByRole('button', { name: 'gotuj' }).click();
    });
    act(() => {
      vi.advanceTimersByTime(UNDO_DURATION_MS);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('znika sam po czasie', () => {
    vi.useFakeTimers();
    renderWithToasts();
    act(() => {
      screen.getByRole('button', { name: 'zapisz' }).click();
    });
    expect(screen.getByRole('alert')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('nieobsłużony błąd domenowy z async pokazuje jego komunikat', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderWithToasts();
    rejectUnhandled({ code: 'NOT_FOUND', message: 'Nie znaleziono przepisu' });
    expect(screen.getByRole('alert')).toHaveTextContent('Nie znaleziono przepisu');
  });

  it('inny nieobsłużony błąd pokazuje ogólny komunikat', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderWithToasts();
    rejectUnhandled(new TypeError('x is undefined'));
    expect(screen.getByRole('alert')).toHaveTextContent(UNEXPECTED_ERROR_MESSAGE);
  });
});
