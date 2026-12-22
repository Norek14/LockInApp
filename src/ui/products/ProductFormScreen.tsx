import { useLiveQuery } from 'dexie-react-hooks';
import { History } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import {
  EMPTY_PRODUCT_FORM,
  productToFormValues,
  type ProductFormValues,
} from '../../application/products/product-form';
import { saveProduct } from '../../application/products/save-product';
import { PRODUCT_CATEGORIES } from '../../domain/model';
import { Screen } from '../components/Screen';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { ArchiveProductSection } from './ArchiveProductSection';
import { ProductForm } from './ProductForm';
import { fromFormState, productHistoryPath, readBack } from './paths';

/** Dodawanie (`/spizarnia/produkt/nowy`) i edycja (`/spizarnia/produkt/:id`) produktu — US-2.2. */
export function ProductFormScreen() {
  const { id } = useParams();
  const back = readBack(useLocation().state);
  const services = useServices();
  const toast = useToast();
  const navigate = useNavigate();
  // `null` = brak produktu; `undefined` = jeszcze wczytuję.
  const existing = useLiveQuery(
    async () => (id === undefined ? null : ((await services.products.getById(id)) ?? null)),
    [services.products, id],
  );

  const submit = async (values: ProductFormValues) => {
    const result = await saveProduct(services, { ...(id !== undefined && { id }), values });
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    toast.show(id === undefined ? 'Dodano produkt' : 'Zapisano zmiany', 'success');
    void navigate(back);
  };

  const title = id === undefined ? 'Nowy produkt' : 'Edycja produktu';
  if (id !== undefined && existing === undefined) {
    return (
      <Screen title={title} backTo={back}>
        <p role="status" className="py-8 text-center text-neutral-500">
          Wczytuję produkt…
        </p>
      </Screen>
    );
  }
  if (id !== undefined && existing === null) {
    return (
      <Screen title={title} backTo={back}>
        <p className="py-8 text-center">Nie znaleziono produktu.</p>
        <Link to={back} className="block text-center font-semibold text-emerald-700">
          Wróć do listy
        </Link>
      </Screen>
    );
  }

  const defaults = existing ? productToFormValues(existing) : newProductDefaults(back);
  return (
    <Screen title={title} backTo={back}>
      <ProductForm key={id ?? 'new'} defaultValues={defaults} onSubmit={submit} />
      {existing && (
        <Link
          to={productHistoryPath(existing.id)}
          state={fromFormState(back)}
          className="mt-4 flex min-h-11 items-center justify-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400"
        >
          <History aria-hidden="true" className="size-5" />
          Historia ruchów
        </Link>
      )}
      {existing && existing.archivedAt === undefined && (
        <ArchiveProductSection product={existing} back={back} />
      )}
    </Screen>
  );
}

/** Nowy produkt dostaje dział wybrany w filtrze listy, z której przyszliśmy. */
function newProductDefaults(back: string): ProductFormValues {
  const category = new URLSearchParams(back.split('?')[1]).get('dzial') ?? '';
  return {
    ...EMPTY_PRODUCT_FORM,
    category: (PRODUCT_CATEGORIES as readonly string[]).includes(category) ? category : '',
  };
}
