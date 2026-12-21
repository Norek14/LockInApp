import { useLiveQuery } from 'dexie-react-hooks';
import { Copy } from 'lucide-react';
import { useState } from 'react';
import { copyPreviousWeekPlan } from '../../application/plan/copy-week-plan';
import type { WeekPlan } from '../../domain/model';
import { plural } from '../../domain/shared/plural';
import { addDays } from '../../domain/week';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';

const recipesText = (n: number) => `${String(n)} ${plural(n, 'przepis', 'przepisy', 'przepisów')}`;

/** „Kopiuj poprzedni tydzień” w pustym planie (US-6.4); ukryty, gdy nie ma czego kopiować. */
export function CopyPreviousWeekButton({ plan }: { readonly plan: WeekPlan }) {
  const services = useServices();
  const toast = useToast();
  const [copying, setCopying] = useState(false);
  const { weekPlans } = services;
  const previousCount = useLiveQuery(async () => {
    const previous = await weekPlans.getByWeekStart(addDays(plan.weekStart, -7));
    return previous ? (await weekPlans.listItems(previous.id)).length : 0;
  }, [weekPlans, plan.weekStart]);
  if (!previousCount) return null;

  const copy = async () => {
    setCopying(true);
    try {
      const result = await copyPreviousWeekPlan(services, { weekPlanId: plan.id });
      if (!result.ok) {
        toast.showError(result.error);
        return;
      }
      const { items, skipped } = result.value;
      if (items.length > 0) {
        toast.show(`Skopiowano ${recipesText(items.length)} z poprzedniego tygodnia`, 'success');
      }
      if (skipped.length > 0) {
        toast.show(`Pominięto zarchiwizowane: ${skipped.join(', ')}`, 'info');
      }
    } finally {
      setCopying(false);
    }
  };

  return (
    <button
      type="button"
      disabled={copying}
      onClick={() => void copy()}
      className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-600 px-5 font-semibold text-emerald-700 active:bg-emerald-50 disabled:opacity-60 dark:text-emerald-400 dark:active:bg-emerald-950"
    >
      <Copy aria-hidden="true" className="size-5" />
      Kopiuj poprzedni tydzień ({recipesText(previousCount)})
    </button>
  );
}
