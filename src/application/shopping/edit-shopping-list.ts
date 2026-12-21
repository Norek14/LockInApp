import type { Id, Product, ShoppingCheck } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';

export const MAX_SHOPPING_PACKAGES = 99;

export interface ShoppingItemCommand {
  readonly weekPlanId: Id;
  readonly productId: Id;
  readonly packages: number;
}

type Services = Pick<
  AppServices,
  'weekPlans' | 'shoppingChecks' | 'products' | 'ids' | 'unitOfWork'
>;

const ALREADY_BOUGHT: DomainError = {
  code: 'SHOPPING_ALREADY_BOUGHT',
  message: 'Pozycja jest już kupiona — odznacz ją, żeby ją zmienić',
};

function validPackages(packages: number): DomainError | undefined {
  return Number.isInteger(packages) && packages >= 1 && packages <= MAX_SHOPPING_PACKAGES
    ? undefined
    : {
        code: 'SHOPPING_INVALID_PACKAGES',
        message: `Liczba opakowań: od 1 do ${String(MAX_SHOPPING_PACKAGES)}`,
      };
}

/** Wspólne sprawdzenia: plan, produkt, dotychczasowy wpis (nie może być już kupiony). */
async function loadItem(
  services: Services,
  weekPlanId: Id,
  productId: Id,
): Promise<Result<{ product: Product; existing: ShoppingCheck | undefined }, DomainError>> {
  if (!(await services.weekPlans.getById(weekPlanId))) {
    return err({ code: 'PLAN_NOT_FOUND', message: 'Nie znaleziono planu tygodnia' });
  }
  const product = await services.products.getById(productId);
  if (!product) return err({ code: 'PRODUCT_NOT_FOUND', message: 'Nie znaleziono produktu' });
  const existing = (await services.shoppingChecks.listByPlan(weekPlanId)).find(
    (c) => c.productId === productId,
  );
  if (existing?.checkedAt !== undefined) return err(ALREADY_BOUGHT);
  return ok({ product, existing });
}

async function saveItem(
  services: Services,
  { weekPlanId, productId, packages }: ShoppingItemCommand,
  manual: boolean,
): Promise<Result<ShoppingCheck, DomainError>> {
  const invalid = validPackages(packages);
  if (invalid) return err(invalid);
  return services.unitOfWork.run(async () => {
    const loaded = await loadItem(services, weekPlanId, productId);
    if (!loaded.ok) return loaded;
    const { product, existing } = loaded.value;
    if (manual && product.archivedAt !== undefined) {
      return err({ code: 'PRODUCT_ARCHIVED', message: 'Produkt jest zarchiwizowany' });
    }
    const check: ShoppingCheck = {
      ...existing,
      id: existing?.id ?? services.ids.next(),
      weekPlanId,
      productId,
      packages,
      packagesEdited: true,
      ...((manual || existing?.manual) && { manual: true }),
    };
    await services.shoppingChecks.save(check);
    return ok(check);
  });
}

/** Zmiana liczby opakowań pozycji przed zakupem (US-7.3); odhaczenie kupi tyle opakowań. */
export const setShoppingPackages = (services: Services, command: ShoppingItemCommand) =>
  saveItem(services, command, false);

/** Ręczne dodanie produktu spoza planu (US-7.3) — pozycja w dziale produktu. */
export const addShoppingItem = (services: Services, command: ShoppingItemCommand) =>
  saveItem(services, command, true);

/** Usunięcie ręcznie dodanej pozycji, zanim została kupiona. */
export async function removeShoppingItem(
  services: Services,
  { weekPlanId, productId }: Omit<ShoppingItemCommand, 'packages'>,
): Promise<Result<void, DomainError>> {
  return services.unitOfWork.run(async () => {
    const loaded = await loadItem(services, weekPlanId, productId);
    if (!loaded.ok) return loaded;
    const { existing } = loaded.value;
    if (!existing?.manual) {
      return err({
        code: 'SHOPPING_NOT_MANUAL',
        message: 'Z listy można usunąć tylko pozycję dodaną ręcznie',
      });
    }
    await services.shoppingChecks.delete(existing.id);
    return ok(undefined);
  });
}
