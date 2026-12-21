import { describe, expect, it } from 'vitest';
import { aProduct } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { adjustStock, STAPLE_NOT_COUNTED } from './adjust-stock';

async function setup() {
  const services = createTestServices();
  await services.products.saveMany([
    aProduct({ id: 'jajka', name: 'Jajka', baseUnit: 'szt', packageSize: 10 }),
    aProduct({ id: 'ryz', name: 'Ryż', packageSize: 1000 }),
    aProduct({ id: 'sol', name: 'Sól', isStaple: true }),
  ]);
  return services;
}

const sumOfMovements = async (services: Awaited<ReturnType<typeof setup>>, productId: string) =>
  (await services.stockMovements.listByProduct(productId)).reduce((sum, m) => sum + m.delta, 0);

describe('adjustStock', () => {
  it('Jajka 6 szt. → 10 szt.: stan 10 i ruch ADJUST +4', async () => {
    const services = await setup();
    await adjustStock(services, { productId: 'jajka', quantity: '6' });

    const result = await adjustStock(services, { productId: 'jajka', quantity: '10' });

    expect(result.ok && result.value).toMatchObject({
      productId: 'jajka',
      delta: 4,
      reason: 'ADJUST',
      createdAt: 1_700_000_000_000,
    });
    expect(await services.pantryStock.get('jajka')).toMatchObject({ quantity: 10 });
    expect((await services.stockMovements.listByProduct('jajka')).map((m) => m.delta)).toEqual([
      6, 4,
    ]);
  });

  it('bez zmiany nie dopisuje ruchu', async () => {
    const services = await setup();
    await adjustStock(services, { productId: 'ryz', quantity: '500' });
    const result = await adjustStock(services, { productId: 'ryz', quantity: ' 500 ' });
    expect(result).toEqual({ ok: true, value: undefined });
    expect(await services.stockMovements.listByProduct('ryz')).toHaveLength(1);
  });

  it('odrzuca niepoprawną ilość, produkt „zawsze w domu” i nieznany produkt', async () => {
    const services = await setup();
    const message = async (productId: string, quantity: string) => {
      const result = await adjustStock(services, { productId, quantity });
      return result.ok ? undefined : result.error.message;
    };
    expect(await message('ryz', '')).toBe('Wpisz ilość');
    expect(await message('ryz', '1,5')).toBe('Wpisz liczbę całkowitą');
    expect(await message('ryz', '-3')).toBe('Wpisz liczbę całkowitą');
    expect(await message('ryz', '2000000')).toBe('Za duża ilość');
    expect(await message('sol', '100')).toBe(STAPLE_NOT_COUNTED);
    expect(await message('brak', '1')).toBe('Nie znaleziono produktu');
    expect(await services.pantryStock.list()).toEqual([]);
  });

  it('własność: po dowolnej sekwencji korekt stan = suma ruchów', async () => {
    // Deterministyczny generator (LCG), żeby błąd dało się odtworzyć.
    let seed = 42;
    const random = (max: number) => {
      seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31;
      return seed % max;
    };
    const services = await setup();
    for (let i = 0; i < 200; i++) {
      const productId = random(2) === 0 ? 'jajka' : 'ryz';
      const result = await adjustStock(services, {
        productId,
        quantity: String(random(5) === 0 ? 0 : random(3000)),
      });
      expect(result.ok).toBe(true);
      const stock = (await services.pantryStock.get(productId))?.quantity ?? 0;
      expect(stock).toBe(await sumOfMovements(services, productId));
      expect(stock).toBeGreaterThanOrEqual(0);
    }
  });
});
