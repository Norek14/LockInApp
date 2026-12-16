import type { ReactNode } from 'react';

interface ScreenProps {
  readonly title: string;
  readonly children?: ReactNode;
}

export function Screen({ title, children }: ScreenProps) {
  return (
    <div className="mx-auto flex max-w-xl flex-col">
      <header className="sticky top-0 z-10 border-b border-neutral-200 bg-neutral-50/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95">
        <h1 className="py-3 text-2xl font-bold tracking-tight">{title}</h1>
      </header>
      <div className="px-4 py-4">{children}</div>
    </div>
  );
}
