import { describe, expect, it } from 'vitest';
import { aProduct } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { ONLY_STAPLES_RUN_LOW, setLowFlag } from './set-low-flag';

async function setup() {
  const services = createTestServices();
  await services.products.saveMany([
    aProduct({ id: 'oliwa', name: 'Oliwa', isStaple: true }),
    aProduct({ id: 'ryz', name: 'Ryż' }),
  ]);
  return services;
}

describe('setLowFlag', () => {
  it('włącza i wyłącza „Kończy się” bez ruchów magazynowych', async () => {
    const services = await setup();

    expect(await setLowFlag(services, { productId: 'oliwa', low: true })).toEqual({
      ok: true,
      value: undefined,
    });
    expect(await services.pantryStock.get('oliwa')).toEqual({
      productId: 'oliwa',
      quantity: 0,
      lowFlag: true,
      updatedAt: 1_700_000_000_000,
    });

    await setLowFlag(services, { productId: 'oliwa', low: false });
    expect(await services.pantryStock.get('oliwa')).toMatchObject({ lowFlag: false });
    expect(await services.stockMovements.listByProduct('oliwa')).toEqual([]);
  });

  it('odrzuca produkt liczony i nieznany', async () => {
    const services = await setup();
    const result = await setLowFlag(services, { productId: 'ryz', low: true });
    expect(result.ok ? undefined : result.error.message).toBe(ONLY_STAPLES_RUN_LOW);
    const missing = await setLowFlag(services, { productId: 'brak', low: true });
    expect(missing.ok ? undefined : missing.error.code).toBe('PRODUCT_NOT_FOUND');
    expect(await services.pantryStock.list()).toEqual([]);
  });
});
