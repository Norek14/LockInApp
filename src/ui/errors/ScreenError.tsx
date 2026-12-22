import { TriangleAlert } from 'lucide-react';
import { useEffect } from 'react';
import { useLocation, useNavigate, useRouteError } from 'react-router';
import { MODE_HOME, modeOfPath } from '../navigation/tabs';

/** Ekran błędu renderowany w miejscu ekranu, który się wysypał — reszta aplikacji działa. */
export function ScreenError() {
  const error = useRouteError();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    console.error(error);
  }, [error]);

  const goBack = () => {
    // 'default' = pierwszy wpis historii; nie ma dokąd wrócić.
    if (location.key === 'default') {
      void navigate(MODE_HOME[modeOfPath(location.pathname) ?? 'kitchen'], { replace: true });
    } else void navigate(-1);
  };

  return (
    <section
      role="alert"
      className="flex min-h-full flex-col items-center justify-center gap-4 p-6 pt-[max(1.5rem,env(safe-area-inset-top))] text-center"
    >
      <TriangleAlert aria-hidden="true" className="size-12 text-amber-500" />
      <h1 className="text-xl font-semibold">Coś poszło nie tak</h1>
      <p className="max-w-xs text-sm text-neutral-600 dark:text-neutral-400">
        Ten ekran napotkał nieoczekiwany błąd. Twoje dane są bezpieczne, a pozostałe zakładki
        działają.
      </p>
      <button
        type="button"
        onClick={goBack}
        className="min-h-11 rounded-xl bg-emerald-600 px-6 font-medium text-white active:bg-emerald-700"
      >
        Wróć
      </button>
    </section>
  );
}
