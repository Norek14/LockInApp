import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

interface ScreenProps {
  readonly title: string;
  /** Ścieżka przycisku „Wróć” w nagłówku (ekrany podrzędne). */
  readonly backTo?: string;
  readonly children?: ReactNode;
}

export function Screen({ title, backTo, children }: ScreenProps) {
  return (
    <div className="mx-auto flex max-w-xl flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-1 border-b border-neutral-200 bg-neutral-50/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95">
        {backTo !== undefined && (
          <Link
            to={backTo}
            aria-label="Wróć"
            className="-ml-3 flex size-11 items-center justify-center text-emerald-700 dark:text-emerald-400"
          >
            <ChevronLeft aria-hidden="true" className="size-7" />
          </Link>
        )}
        <h1 className="py-3 text-2xl font-bold tracking-tight">{title}</h1>
      </header>
      <div className="px-4 py-4">{children}</div>
    </div>
  );
}
