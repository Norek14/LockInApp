import { describe, expect, it } from 'vitest';
import { aProduct } from '../../application/testing/fixtures';
import type { ShoppingLine, ShoppingSection } from '../../domain/shopping';
import { shoppingListText } from './shopping-text';

const line = (overrides: Partial<ShoppingLine> & Pick<ShoppingLine, 'product'>): ShoppingLine => ({
  reason: 'plan',
  needed: 0,
  inStock: 0,
  missing: 0,
  packages: 1,
  checked: false,
  ...overrides,
});

describe('shoppingListText', () => {
  it('nieodhaczone pozycje pogrupowane działami; puste działy pomija', () => {
    const sections: ShoppingSection[] = [
      {
        category: 'meat_fish',
        lines: [
          line({ product: aProduct({ name: 'Pierś z kurczaka', packageSize: 500 }) }),
          line({ product: aProduct({ name: 'Łosoś' }), checked: true }),
        ],
      },
      {
        category: 'dairy_eggs',
        lines: [line({ product: aProduct({ name: 'Mleko' }), checked: true })],
      },
      {
        category: 'produce',
        lines: [
          line({
            product: aProduct({ name: 'Banan', baseUnit: 'szt', packageSize: 1 }),
            packages: 6,
            reason: 'manual',
          }),
        ],
      },
      {
        category: 'sauces_spices',
        lines: [line({ product: aProduct({ name: 'Oliwa', isStaple: true }), reason: 'low' })],
      },
    ];

    expect(shoppingListText('Zakupy: 21–27 grudnia 2026', sections)).toBe(
      [
        'Zakupy: 21–27 grudnia 2026',
        '',
        'Mięso i ryby',
        '- Pierś z kurczaka — 1 opak. (~500 g)',
        '',
        'Warzywa i owoce',
        '- Banan — 6 opak. (~6 szt.)',
        '',
        'Sosy i przyprawy',
        '- Oliwa — 1 opak.',
      ].join('\n'),
    );
  });
});
