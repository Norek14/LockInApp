import { describe, expect, it } from 'vitest';
import { createTestServices } from '../testing/test-services';
import { saveTargets } from './save-targets';
import {
  previewCarbs,
  PROTEIN_FAT_EXCEED_KCAL,
  targetsFormSchema,
  targetsToFormValues,
} from './targets-form';

const VALUES = { kcal: '2500', protein: '190', fat: '70', mealsPerDay: '4' };

describe('targetsFormSchema', () => {
  it('2500 kcal, 190 g B, 70 g T → węglowodany 278 g', () => {
    expect(targetsFormSchema.parse(VALUES)).toEqual({
      macroTargets: { kcal: 2500, protein: 190, fat: 70, carbs: 278 },
      mealsPerDay: 4,
    });
  });

  it('odrzuca białko i tłuszcz przekraczające kalorie oraz wartości spoza zakresu', () => {
    const issues = (values: typeof VALUES) => {
      const result = targetsFormSchema.safeParse(values);
      const messages: Record<string, string> = {};
      if (!result.success)
        for (const i of result.error.issues) messages[i.path.join('.')] ??= i.message;
      return messages;
    };
    expect(issues({ ...VALUES, protein: '400', fat: '200' })).toEqual({
      fat: PROTEIN_FAT_EXCEED_KCAL,
    });
    expect(issues({ kcal: '500', protein: '1,5', fat: '', mealsPerDay: '9' })).toEqual({
      kcal: 'Min. 800 kcal',
      protein: 'Wpisz liczbę całkowitą',
      fat: 'Wymagane',
      mealsPerDay: 'Maks. 8',
    });
  });

  it('podgląd węglowodanów i odtworzenie wartości formularza', () => {
    expect(previewCarbs(VALUES)).toBe(278);
    expect(previewCarbs({ ...VALUES, fat: '' })).toBeUndefined();
    const parsed = targetsFormSchema.parse(VALUES);
    expect(targetsToFormValues(parsed)).toEqual(VALUES);
  });
});

describe('saveTargets', () => {
  it('zapisuje cele i liczbę posiłków w settings', async () => {
    const services = createTestServices();
    const result = await saveTargets(services, { ...VALUES, mealsPerDay: '3' });

    expect(result.ok).toBe(true);
    expect(await services.settings.get('macroTargets')).toEqual({
      kcal: 2500,
      protein: 190,
      fat: 70,
      carbs: 278,
    });
    expect(await services.settings.get('mealsPerDay')).toBe(3);
  });

  it('nie zapisuje niepoprawnych celów', async () => {
    const services = createTestServices();
    const result = await saveTargets(services, { ...VALUES, kcal: 'dużo' });
    expect(result).toEqual({
      ok: false,
      error: { code: 'TARGETS_INVALID', message: 'Wpisz liczbę całkowitą' },
    });
    expect(await services.settings.get('macroTargets')).toBeUndefined();
  });
});
