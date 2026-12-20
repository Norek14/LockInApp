import { Search } from 'lucide-react';
import { useEffect, useRef } from 'react';

interface SearchFieldProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly label: string;
  readonly autoFocus?: boolean;
}

/** Pole wyszukiwania z lupą (natywny przycisk czyszczenia WebKita zostaje). */
export function SearchField({ value, onChange, label, autoFocus = false }: SearchFieldProps) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  return (
    <div className="relative">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-neutral-400"
      />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        placeholder={label}
        aria-label={label}
        enterKeyHint="search"
        autoComplete="off"
        className="min-h-11 w-full rounded-xl border border-neutral-300 bg-white py-2 pr-3 pl-10 text-base dark:border-neutral-700 dark:bg-neutral-900"
      />
    </div>
  );
}
