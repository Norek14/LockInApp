import { useSearchParams } from 'react-router';
import type { IsoDate } from '../../domain/model';
import { isIsoDate, mondayOf, weekStart } from '../../domain/week';
import { useServices } from '../services/services-context';

/** Tydzień z adresu (`?tydzien=YYYY-MM-DD`, poniedziałek); bez parametru — bieżący. */
export function useSelectedWeek() {
  const { clock } = useServices();
  const [params, setParams] = useSearchParams();
  const current = weekStart(clock.now());
  const requested = params.get('tydzien');
  const week = requested !== null && isIsoDate(requested) ? mondayOf(requested) : current;
  const goTo = (next: IsoDate) => {
    setParams(next === current ? {} : { tydzien: next }, { replace: true });
  };
  return { week, current, goTo };
}
