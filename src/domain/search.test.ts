import { describe, expect, it } from 'vitest';
import { filterProducts } from './product-search';
import { matchesQuery, searchKey } from './search';
import type { Product } from './model';

describe('searchKey', () => {
  it('usuwa wielkość liter i polskie znaki, także ł', () => {
    expect(searchKey('  ŁOSOŚ   Wędzony ')).toBe('losos wedzony');
    expect(searchKey('Żółć źdźbło')).toBe('zolc zdzblo');
  });
});

describe('matchesQuery', () => {
  it.each([
    ['Skyr naturalny', 'skyr'],
    ['Skyr naturalny', 'SKYR'],
    ['Łosoś wędzony', 'losos'],
    ['Łosoś wędzony', 'łosoś'],
    ['Pierś z kurczaka', 'kurczak pier'],
    ['Cokolwiek', ''],
    ['Cokolwiek', '   '],
  ])('„%s” pasuje do „%s”', (text, query) => {
    expect(matchesQuery(text, query)).toBe(true);
  });

  it.each([
    ['Skyr naturalny', 'jogurt'],
    ['Pierś z kurczaka', 'kurczak indyk'],
  ])('„%s” nie pasuje do „%s”', (text, query) => {
    expect(matchesQuery(text, query)).toBe(false);
  });
});

describe('filterProducts', () => {
  const product = (name: string, category: Product['category']): Product => ({
    id: name,
    slug: name,
    name,
    category,
    baseUnit: 'g',
    kcal: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    packageSize: 1,
    isStaple: false,
  });
  const products = [
    product('Skyr pitny', 'dairy_eggs'),
    product('Twaróg', 'dairy_eggs'),
    product('Jajka', 'dairy_eggs'),
    product('Skyr naturalny', 'dairy_eggs'),
    product('Łosoś', 'meat_fish'),
  ];

  it('wyszukiwanie zwraca tylko pasujące, alfabetycznie', () => {
    expect(filterProducts(products, { query: 'skyr' }).map((p) => p.name)).toEqual([
      'Skyr naturalny',
      'Skyr pitny',
    ]);
  });

  it('filtr działu zwraca tylko ten dział, alfabetycznie po polsku', () => {
    expect(filterProducts(products, { category: 'dairy_eggs' }).map((p) => p.name)).toEqual([
      'Jajka',
      'Skyr naturalny',
      'Skyr pitny',
      'Twaróg',
    ]);
  });

  it('łączy wyszukiwanie z działem', () => {
    expect(filterProducts(products, { query: 'losos', category: 'dairy_eggs' })).toEqual([]);
    expect(filterProducts(products, { query: 'losos' }).map((p) => p.name)).toEqual(['Łosoś']);
  });
});
