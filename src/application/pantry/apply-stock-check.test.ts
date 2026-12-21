import { describe, expect, it } from 'vitest';
import { aProduct } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { adjustStock } from './adjust-stock';
import { applyStockCheck } from './apply-stock-check';

async function setup() {
  const services = createTestServices();
  await services.products.saveMany([
    aProduct({ id: 'kurczak' }),
    aProduct({ id: 'ryz' }),
    aProduct({ id: 'skyr' }),
    aProduct({ id: 'oliwa', isStaple: true }),
  ]);
  await adjustStock(services, { productId: 'kurczak', quantity: '300' });
  await adjustStock(services, { productId: 'ryz', quantity: '1000' });
  return services;
}

describe('applyStockCheck (US-4.4)', () => {
  it('korekty różnic jako ADJUST w jednym batchu, potwierdzone bez ruchu, data kontroli', async () => {
    const services = await setup();

    const result = await applyStockCheck(services, {
      counts: [
        { productId: 'kurczak', quantity: 300 }, // Zgadza się
        { productId: 'ryz', quantity: 400 },
        { productId: 'skyr', quantity: 450 },
      ],
    });

    if (!result.ok) throw new Error(result.error.message);
    const { movements } = result.value;
    expect(movements.map((m) => [m.productId, m.delta, m.reason])).toEqual([
      ['ryz', -600, 'ADJUST'],
      ['skyr', 450, 'ADJUST'],
    ]);
    expect(new Set(movements.map((m) => m.batchId)).size).toBe(1);
    expect((await services.pantryStock.get('ryz'))?.quantity).toBe(400);
    expect((await services.pantryStock.get('skyr'))?.quantity).toBe(450);
    expect(await services.settings.get('lastStockCheckAt')).toBe(services.clock.now());
  });

  it('wszystko się zgadza → bez ruchów, ale z datą kontroli', async () => {
    const services = await setup();
    const result = await applyStockCheck(services, {
      counts: [{ productId: 'kurczak', quantity: 300 }],
    });
    expect(result.ok && result.value.movements).toEqual([]);
    expect(await services.settings.get('lastStockCheckAt')).toBeDefined();
  });

  it('błąd w jednej pozycji (staple, ułamek) → nic nie zapisuje', async () => {
    const services = await setup();
    expect(
      await applyStockCheck(services, {
        counts: [
          { productId: 'ryz', quantity: 0 },
          { productId: 'oliwa', quantity: 1 },
        ],
      }),
    ).toMatchObject({ ok: false, error: { code: 'STAPLE_NOT_COUNTED' } });
    expect(
      await applyStockCheck(services, { counts: [{ productId: 'ryz', quantity: 1.5 }] }),
    ).toMatchObject({ ok: false, error: { code: 'STOCK_INVALID' } });
    expect((await services.pantryStock.get('ryz'))?.quantity).toBe(1000);
    expect(await services.settings.get('lastStockCheckAt')).toBeUndefined();
  });
});
