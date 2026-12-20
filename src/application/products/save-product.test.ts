import { describe, expect, it } from 'vitest';
import { recipeMacros } from '../../domain/macros';
import { aProduct } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import {
  EMPTY_PRODUCT_FORM,
  GRAMS_PER_PIECE_REQUIRED,
  productFormSchema,
  productToFormValues,
  type ProductFormValues,
} from './product-form';
import { saveProduct } from './save-product';

const SKYR: ProductFormValues = {
  ...EMPTY_PRODUCT_FORM,
  name: 'Skyr naturalny',
  category: 'dairy_eggs',
  baseUnit: 'g',
  kcal: '63',
  protein: '11',
  carbs: '4',
  fat: '0',
  packageSize: '450',
  packageLabel: 'kubek 450 g',
};

const messagesFor = (values: ProductFormValues) => {
  const result = productFormSchema.safeParse(values);
  const messages: Record<string, string> = {};
  // Pierwszy komunikat dla pola — tak jak pokazuje go formularz.
  if (!result.success)
    for (const i of result.error.issues) messages[i.path.join('.')] ??= i.message;
  return messages;
};

describe('productFormSchema', () => {
  it('zamienia pola tekstowe na liczby, z przecinkiem lub kropką', () => {
    const result = productFormSchema.parse({ ...SKYR, protein: '10,5', carbs: ' 3.8 ' });
    expect(result).toMatchObject({ protein: 10.5, carbs: 3.8, kcal: 63, packageSize: 450 });
  });

  it('pomija pusty opis opakowania i wagę sztuki dla g/ml', () => {
    const result = productFormSchema.parse({ ...SKYR, packageLabel: '  ', gramsPerPiece: '60' });
    expect(result.packageLabel).toBeUndefined();
    expect('gramsPerPiece' in result).toBe(false);
  });

  it('wymaga wagi sztuki dla jednostki szt.', () => {
    const eggs = { ...SKYR, name: 'Jajka L', baseUnit: 'szt', packageSize: '10' };
    expect(messagesFor(eggs)).toEqual({ gramsPerPiece: GRAMS_PER_PIECE_REQUIRED });
    expect(messagesFor({ ...eggs, gramsPerPiece: '0' })).toEqual({
      gramsPerPiece: GRAMS_PER_PIECE_REQUIRED,
    });
    expect(productFormSchema.parse({ ...eggs, gramsPerPiece: '62,5' }).gramsPerPiece).toBe(62.5);
  });

  it('zgłasza błędy pól z polskimi komunikatami', () => {
    expect(
      messagesFor({
        ...EMPTY_PRODUCT_FORM,
        kcal: 'abc',
        protein: '-1',
        carbs: '101',
        packageSize: '1,5',
      }),
    ).toEqual({
      name: 'Podaj nazwę',
      category: 'Wybierz dział',
      kcal: 'Wpisz liczbę, np. 12,5',
      protein: 'Wpisz liczbę, np. 12,5',
      carbs: 'Maks. 100',
      fat: 'Wymagane',
      packageSize: 'Wpisz liczbę całkowitą',
    });
  });

  it('zgłasza brak wagi sztuki razem z błędami innych pól', () => {
    expect(messagesFor({ ...EMPTY_PRODUCT_FORM, baseUnit: 'szt' })).toMatchObject({
      name: 'Podaj nazwę',
      gramsPerPiece: GRAMS_PER_PIECE_REQUIRED,
    });
  });

  it('odrzuca opakowanie 0, kcal ponad 900 i nazwę bez liter ani cyfr', () => {
    expect(messagesFor({ ...SKYR, packageSize: '0', kcal: '901', name: '%%' })).toEqual({
      name: 'Nazwa musi zawierać litery lub cyfry',
      kcal: 'Maks. 900',
      packageSize: 'Musi być większe od 0',
    });
  });

  it('odrzuca sumę B + W + T powyżej 100 g', () => {
    expect(messagesFor({ ...SKYR, protein: '50', carbs: '40', fat: '11' })).toEqual({
      fat: 'Suma B, W i T przekracza 100 g na 100 g',
    });
  });

  it('productToFormValues odtwarza produkt po parsowaniu', () => {
    const product = aProduct({ baseUnit: 'szt', gramsPerPiece: 62.5, protein: 12.6 });
    const values = productToFormValues(product);
    expect(values.protein).toBe('12,6');
    expect({ ...product, ...productFormSchema.parse(values) }).toEqual(product);
    expect(productFormSchema.parse(values)).not.toHaveProperty('id');
  });
});

describe('saveProduct', () => {
  it('zapisuje nowy produkt ze slugiem z nazwy', async () => {
    const services = createTestServices();
    const result = await saveProduct(services, { values: SKYR });

    expect(result).toEqual({
      ok: true,
      value: {
        id: 'id-1',
        slug: 'skyr-naturalny',
        name: 'Skyr naturalny',
        category: 'dairy_eggs',
        baseUnit: 'g',
        kcal: 63,
        protein: 11,
        carbs: 4,
        fat: 0,
        packageSize: 450,
        packageLabel: 'kubek 450 g',
        isStaple: false,
      },
    });
    expect(await services.products.getBySlug('skyr-naturalny')).toMatchObject({ id: 'id-1' });
  });

  it('nadaje unikalny slug, gdy nazwa jest zajęta (także przez zarchiwizowany produkt)', async () => {
    const services = createTestServices();
    await services.products.saveMany([
      aProduct({ slug: 'skyr-naturalny' }),
      aProduct({ slug: 'skyr-naturalny-2', archivedAt: 1 }),
    ]);

    const result = await saveProduct(services, { values: { ...SKYR, name: 'SKYR  naturalny!' } });

    expect(result.ok && result.value.slug).toBe('skyr-naturalny-3');
  });

  it('edycja zachowuje id, slug i archiwizację, zmienia pozostałe pola', async () => {
    const services = createTestServices();
    const existing = aProduct({
      id: 'p-1',
      slug: 'jajka-l',
      name: 'Jajka L',
      baseUnit: 'szt',
      gramsPerPiece: 60,
      archivedAt: 5,
    });
    await services.products.save(existing);

    const result = await saveProduct(services, {
      id: 'p-1',
      values: { ...SKYR, name: 'Skyr waniliowy', packageLabel: '' },
    });

    const saved = await services.products.getById('p-1');
    expect(result).toEqual({ ok: true, value: saved });
    expect(saved).toMatchObject({
      id: 'p-1',
      slug: 'jajka-l',
      name: 'Skyr waniliowy',
      archivedAt: 5,
    });
    expect(saved).not.toHaveProperty('gramsPerPiece');
    expect(saved).not.toHaveProperty('packageLabel');
  });

  it('zwraca błąd walidacji i niczego nie zapisuje', async () => {
    const services = createTestServices();
    const result = await saveProduct(services, {
      values: { ...SKYR, baseUnit: 'szt', gramsPerPiece: '' },
    });

    expect(result).toEqual({
      ok: false,
      error: { code: 'PRODUCT_INVALID', message: GRAMS_PER_PIECE_REQUIRED },
    });
    expect(await services.products.list({ includeArchived: true })).toEqual([]);
  });

  it('zwraca błąd, gdy edytowany produkt nie istnieje', async () => {
    const result = await saveProduct(createTestServices(), { id: 'brak', values: SKYR });
    expect(result).toEqual({
      ok: false,
      error: { code: 'PRODUCT_NOT_FOUND', message: 'Nie znaleziono produktu' },
    });
  });

  it('zmiana kcal produktu przelicza makro przepisów, które go używają', async () => {
    const services = createTestServices();
    await services.products.save(aProduct({ id: 'p-1', kcal: 110, protein: 23, carbs: 0, fat: 2 }));
    const macrosOf200g = async () => {
      const product = await services.products.getById('p-1');
      if (product === undefined) throw new Error('brak produktu');
      return recipeMacros([{ product, quantity: 200 }]);
    };
    expect((await macrosOf200g()).kcal).toBe(220);

    const product = await services.products.getById('p-1');
    if (product === undefined) throw new Error('brak produktu');
    await saveProduct(services, {
      id: 'p-1',
      values: { ...productToFormValues(product), kcal: '123' },
    });

    expect((await macrosOf200g()).kcal).toBe(246);
  });
});
