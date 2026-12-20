import { useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import {
  EMPTY_RECIPE_FORM,
  recipeToFormValues,
  type RecipeFormValues,
} from '../../application/recipes/recipe-form';
import { saveRecipe } from '../../application/recipes/save-recipe';
import type { Id, Product } from '../../domain/model';
import { Screen } from '../components/Screen';
import { useProducts } from '../products/useProducts';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { readBack, recipePath } from './paths';
import { RecipeForm } from './RecipeForm';
import { useRecipeDetails, type RecipeDetailsData } from './useRecipeDetails';

/** Nowy przepis (`/przepisy/nowy`) i edycja (`/przepisy/:id/edycja`) — US-3.3. */
export function RecipeFormScreen() {
  const { id } = useParams();
  // Dokąd wraca lista: przy edycji przechodzimy przez szczegóły, które wracają tutaj.
  const listBack = readBack(useLocation().state);
  const catalog = useProducts();
  const details = useRecipeDetails(id ?? '');

  const title = id === undefined ? 'Nowy przepis' : 'Edycja przepisu';
  const backTo = id === undefined ? listBack : recipePath(id);
  const screen = (content: ReactNode) => (
    <Screen title={title} backTo={backTo} backState={{ back: listBack }}>
      {content}
    </Screen>
  );

  if (catalog === undefined || (id !== undefined && details === undefined)) {
    return screen(
      <p role="status" className="py-8 text-center text-neutral-500">
        Wczytuję…
      </p>,
    );
  }
  if (id !== undefined && !details) {
    return screen(
      <>
        <p className="py-8 text-center">Nie znaleziono przepisu.</p>
        <Link to={listBack} className="block text-center font-semibold text-emerald-700">
          Wróć do listy
        </Link>
      </>,
    );
  }
  return screen(
    <LoadedRecipeForm
      id={id}
      details={details ?? undefined}
      catalog={catalog}
      listBack={listBack}
    />,
  );
}

function LoadedRecipeForm({
  id,
  details,
  catalog,
  listBack,
}: {
  readonly id: Id | undefined;
  readonly details: RecipeDetailsData | undefined;
  readonly catalog: readonly Product[];
  readonly listBack: string;
}) {
  const services = useServices();
  const toast = useToast();
  const navigate = useNavigate();

  const productById = useMemo(
    () => new Map([...(details?.products ?? []), ...catalog].map((p) => [p.id, p])),
    [details, catalog],
  );
  // Wartości startowe liczymy raz — odświeżenie katalogu nie może nadpisać wpisanych danych.
  const [defaults] = useState(() =>
    details ? recipeToFormValues(details.recipe, details.ingredients) : EMPTY_RECIPE_FORM,
  );

  const submit = async (values: RecipeFormValues) => {
    const result = await saveRecipe(services, { ...(id !== undefined && { id }), values });
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    toast.show(id === undefined ? 'Dodano przepis' : 'Zapisano zmiany', 'success');
    void navigate(recipePath(result.value.id), { state: { back: listBack } });
  };

  return (
    <RecipeForm
      key={id ?? 'new'}
      defaultValues={defaults}
      catalog={catalog}
      productById={productById}
      onSubmit={submit}
    />
  );
}
