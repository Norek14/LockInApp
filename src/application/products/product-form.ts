import { z } from 'zod';
import {
  BASE_UNITS,
  PRODUCT_CATEGORIES,
  type BaseUnit,
  type Product,
  type ProductCategory,
} from '../../domain/model';
import { slugify } from '../../domain/slug';

/**
 * Formularz produktu (US-2.2): pola liczbowe jako tekst z klawiatury (`inputmode=decimal`
 * na iPhonie z polskim układem daje przecinek), schemat zamienia je na liczby.
 * Ten sam schemat waliduje formularz (zodResolver) i use case `saveProduct`.
 */

export const GRAMS_PER_PIECE_REQUIRED = 'Podaj wagę 1 szt. w gramach';
export const NAME_MAX_LENGTH = 120;
export const KCAL_MAX = 900;

const DECIMAL = /^\d+([.,]\d+)?$/;
const INTEGER = /^\d+$/;

const parseDecimal = (value: string) => Number(value.trim().replace(',', '.'));

const decimal = (max?: number) =>
  z
    .string()
    .trim()
    .min(1, 'Wymagane')
    .regex(DECIMAL, 'Wpisz liczbę, np. 12,5')
    .transform(parseDecimal)
    .pipe(
      max === undefined ? z.number() : z.number().max(max, `Maks. ${max.toLocaleString('pl')}`),
    );

const optionalText = z
  .string()
  .trim()
  .transform((value) => (value === '' ? undefined : value));

const choice = <T extends string>(values: readonly T[], message: string) =>
  z
    .string()
    .refine((value) => (values as readonly string[]).includes(value), message)
    .transform((value) => value as T);

export const productFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Podaj nazwę')
      .max(NAME_MAX_LENGTH, `Maks. ${String(NAME_MAX_LENGTH)} znaków`)
      .refine((name) => slugify(name) !== '', 'Nazwa musi zawierać litery lub cyfry'),
    category: choice<ProductCategory>(PRODUCT_CATEGORIES, 'Wybierz dział'),
    baseUnit: choice<BaseUnit>(BASE_UNITS, 'Wybierz jednostkę'),
    kcal: decimal(KCAL_MAX),
    protein: decimal(100),
    carbs: decimal(100),
    fat: decimal(100),
    gramsPerPiece: z.string().trim(),
    packageSize: z
      .string()
      .trim()
      .min(1, 'Wymagane')
      .regex(INTEGER, 'Wpisz liczbę całkowitą')
      .transform(Number)
      .pipe(z.number().int().positive('Musi być większe od 0')),
    packageLabel: optionalText.pipe(z.string().max(60, 'Maks. 60 znaków').optional()),
    isStaple: z.boolean(),
  })
  .refine((form) => form.baseUnit !== 'szt' || readPieceWeight(form.gramsPerPiece) !== undefined, {
    path: ['gramsPerPiece'],
    error: GRAMS_PER_PIECE_REQUIRED,
    // Sprawdzamy także wtedy, gdy inne pola mają błędy — formularz pokaże wszystkie naraz.
    // Czytamy tylko `baseUnit` i `gramsPerPiece`, które zawsze są tekstem.
    when: () => true,
  })
  .transform((form, ctx): ProductInput => {
    const { gramsPerPiece: rawPiece, packageLabel, ...fields } = form;
    const rest = { ...fields, ...(packageLabel !== undefined && { packageLabel }) };
    if (rest.protein + rest.carbs + rest.fat > 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['fat'],
        message: 'Suma B, W i T przekracza 100 g na 100 g',
      });
    }
    const grams = readPieceWeight(rawPiece);
    return rest.baseUnit === 'szt' && grams !== undefined
      ? { ...rest, gramsPerPiece: grams }
      : rest;
  });

/** Surowe wartości pól formularza. */
export type ProductFormValues = z.input<typeof productFormSchema>;
/** Dane produktu po walidacji (bez id, sluga i archiwizacji). */
export type ProductInput = Omit<Product, 'id' | 'slug' | 'archivedAt'>;

export const EMPTY_PRODUCT_FORM: ProductFormValues = {
  name: '',
  category: '',
  baseUnit: 'g',
  kcal: '',
  protein: '',
  carbs: '',
  fat: '',
  gramsPerPiece: '',
  packageSize: '',
  packageLabel: '',
  isStaple: false,
};

const formatDecimal = (value: number) => String(value).replace('.', ',');

/** Wartości startowe formularza edycji istniejącego produktu. */
export function productToFormValues(product: Product): ProductFormValues {
  return {
    name: product.name,
    category: product.category,
    baseUnit: product.baseUnit,
    kcal: formatDecimal(product.kcal),
    protein: formatDecimal(product.protein),
    carbs: formatDecimal(product.carbs),
    fat: formatDecimal(product.fat),
    gramsPerPiece: product.gramsPerPiece === undefined ? '' : formatDecimal(product.gramsPerPiece),
    packageSize: String(product.packageSize),
    packageLabel: product.packageLabel ?? '',
    isStaple: product.isStaple,
  };
}

function readPieceWeight(value: string): number | undefined {
  const grams = readDecimal(value);
  return grams !== undefined && grams > 0 ? grams : undefined;
}

/** Odczyt liczby z pola formularza do podglądu na żywo (np. ostrzeżenia o kcal). */
export function readDecimal(value: string): number | undefined {
  const trimmed = value.trim();
  return DECIMAL.test(trimmed) ? parseDecimal(trimmed) : undefined;
}
