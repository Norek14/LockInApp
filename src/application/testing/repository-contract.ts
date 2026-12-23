import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Repositories, UnitOfWork } from '../ports';
import {
  anActivity,
  aMovement,
  anExercise,
  anIngredient,
  aProduct,
  aRecipe,
  aShoppingCheck,
  aStock,
  aWeekPlan,
  aWeekPlanItem,
  aWorkout,
  aWorkoutSet,
  aWorkoutTemplate,
} from './fixtures';

export type RepositoryHarness = Repositories & { unitOfWork: UnitOfWork };

/** Ten sam zestaw testów dla każdej implementacji repozytoriów (in-memory i Dexie). */
export function describeRepositoryContract(
  name: string,
  setup: () => Promise<{ repos: RepositoryHarness; teardown?: () => Promise<void> }>,
): void {
  describe(`Repozytoria: ${name}`, () => {
    let repos: RepositoryHarness;
    let teardown: (() => Promise<void>) | undefined;

    beforeEach(async () => {
      ({ repos, teardown } = await setup());
    });

    afterEach(async () => {
      await teardown?.();
    });

    const rejectsWithConstraint = (promise: Promise<unknown>) =>
      expect(promise).rejects.toMatchObject({ name: 'ConstraintError' });

    describe('products', () => {
      it('zapisuje i odczytuje po id oraz slug (pola opcjonalne bez zmian)', async () => {
        const product = aProduct({ slug: 'ryz-basmati' });
        const egg = aProduct({ slug: 'jajko', baseUnit: 'szt', gramsPerPiece: 60 });
        await repos.products.save(product);
        await repos.products.save(egg);

        expect(await repos.products.getById(product.id)).toEqual(product);
        expect(await repos.products.getBySlug('jajko')).toEqual(egg);
        expect(await repos.products.getBySlug('brak')).toBeUndefined();
      });

      it('save aktualizuje istniejący rekord (upsert)', async () => {
        const product = aProduct();
        await repos.products.save(product);
        await repos.products.save({ ...product, name: 'Ryż jaśminowy' });

        expect((await repos.products.getById(product.id))?.name).toBe('Ryż jaśminowy');
        expect(await repos.products.list()).toHaveLength(1);
      });

      it('list pomija zarchiwizowane i sortuje po polsku', async () => {
        await repos.products.save(aProduct({ name: 'Ser' }));
        await repos.products.save(aProduct({ name: 'Łosoś' }));
        await repos.products.save(aProduct({ name: 'Jajka' }));
        await repos.products.save(aProduct({ name: 'Mąka', archivedAt: 1 }));

        const names = (await repos.products.list()).map((p) => p.name);
        expect(names).toEqual(['Jajka', 'Łosoś', 'Ser']);
        expect(await repos.products.list({ includeArchived: true })).toHaveLength(4);
      });

      it('odrzuca duplikat slug', async () => {
        await repos.products.save(aProduct({ slug: 'mleko' }));
        await rejectsWithConstraint(repos.products.save(aProduct({ slug: 'mleko' })));
      });

      it('saveMany: upsert wielu rekordów', async () => {
        const existing = aProduct({ slug: 'mleko' });
        await repos.products.save(existing);
        await repos.products.saveMany([
          { ...existing, name: 'Mleko 2%' },
          aProduct({ slug: 'skyr' }),
        ]);

        expect((await repos.products.getBySlug('mleko'))?.name).toBe('Mleko 2%');
        expect(await repos.products.list()).toHaveLength(2);
      });

      it('saveMany: duplikat slug odrzuca całą partię', async () => {
        await repos.products.save(aProduct({ slug: 'mleko' }));

        await rejectsWithConstraint(
          repos.products.saveMany([aProduct({ slug: 'skyr' }), aProduct({ slug: 'mleko' })]),
        );
        await rejectsWithConstraint(
          repos.products.saveMany([aProduct({ slug: 'jajka' }), aProduct({ slug: 'jajka' })]),
        );
        expect((await repos.products.list()).map((p) => p.slug)).toEqual(['mleko']);
      });
    });

    describe('recipes', () => {
      it('saveMany: upsert wielu przepisów, duplikat slug odrzuca partię', async () => {
        await repos.recipes.saveMany([aRecipe({ slug: 'a' }), aRecipe({ slug: 'b' })]);
        expect(await repos.recipes.list()).toHaveLength(2);

        await rejectsWithConstraint(
          repos.recipes.saveMany([aRecipe({ slug: 'c' }), aRecipe({ slug: 'a' })]),
        );
        expect(await repos.recipes.getBySlug('c')).toBeUndefined();
      });

      it('replaceIngredientsOfRecipes zastępuje skład tylko wskazanych przepisów', async () => {
        await repos.recipes.replaceIngredients('r1', [
          anIngredient({ recipeId: 'r1', productId: 'a' }),
        ]);
        await repos.recipes.replaceIngredients('r2', [
          anIngredient({ recipeId: 'r2', productId: 'a' }),
        ]);
        await repos.recipes.replaceIngredients('r3', [
          anIngredient({ recipeId: 'r3', productId: 'a' }),
        ]);

        await repos.recipes.replaceIngredientsOfRecipes(
          new Map([
            [
              'r1',
              [
                anIngredient({ recipeId: 'r1', productId: 'b' }),
                anIngredient({ recipeId: 'r1', productId: 'c' }),
              ],
            ],
            ['r2', []],
          ]),
        );

        const productsOf = async (id: string) =>
          (await repos.recipes.getIngredients(id)).map((i) => i.productId).sort();
        expect(await productsOf('r1')).toEqual(['b', 'c']);
        expect(await productsOf('r2')).toEqual([]);
        expect(await productsOf('r3')).toEqual(['a']);
      });

      it('replaceIngredientsOfRecipes: duplikat pary odrzuca całość i zostawia poprzedni skład', async () => {
        await repos.recipes.replaceIngredients('r1', [
          anIngredient({ recipeId: 'r1', productId: 'a' }),
        ]);

        await rejectsWithConstraint(
          repos.recipes.replaceIngredientsOfRecipes(
            new Map([
              [
                'r1',
                [
                  anIngredient({ recipeId: 'r1', productId: 'b' }),
                  anIngredient({ recipeId: 'r1', productId: 'b' }),
                ],
              ],
            ]),
          ),
        );
        expect((await repos.recipes.getIngredients('r1')).map((i) => i.productId)).toEqual(['a']);
      });

      it('zapisuje przepis, pomija zarchiwizowane w list', async () => {
        const recipe = aRecipe({ slug: 'kurczak-ryz', fridgeDays: 3 });
        await repos.recipes.save(recipe);
        await repos.recipes.save(aRecipe({ archivedAt: 1 }));

        expect(await repos.recipes.getBySlug('kurczak-ryz')).toEqual(recipe);
        expect(await repos.recipes.list()).toEqual([recipe]);
      });

      it('listAllIngredients zwraca składniki wszystkich przepisów', async () => {
        expect(await repos.recipes.listAllIngredients()).toEqual([]);
        await repos.recipes.replaceIngredients('r1', [
          anIngredient({ recipeId: 'r1', productId: 'a' }),
          anIngredient({ recipeId: 'r1', productId: 'b' }),
        ]);
        await repos.recipes.replaceIngredients('r2', [
          anIngredient({ recipeId: 'r2', productId: 'a' }),
        ]);

        const pairs = (await repos.recipes.listAllIngredients())
          .map((i) => `${i.recipeId}:${i.productId}`)
          .sort();
        expect(pairs).toEqual(['r1:a', 'r1:b', 'r2:a']);
      });

      it('replaceIngredients zastępuje cały skład', async () => {
        const recipeId = 'r1';
        await repos.recipes.replaceIngredients(recipeId, [
          anIngredient({ recipeId, productId: 'a' }),
          anIngredient({ recipeId, productId: 'b' }),
        ]);
        await repos.recipes.replaceIngredients(recipeId, [
          anIngredient({ recipeId, productId: 'c' }),
        ]);
        await repos.recipes.replaceIngredients('r2', [
          anIngredient({ recipeId: 'r2', productId: 'a' }),
        ]);

        const ingredients = await repos.recipes.getIngredients(recipeId);
        expect(ingredients.map((i) => i.productId)).toEqual(['c']);
      });

      it('odrzuca ten sam produkt dwa razy i zostawia poprzedni skład', async () => {
        const recipeId = 'r1';
        await repos.recipes.replaceIngredients(recipeId, [
          anIngredient({ recipeId, productId: 'a' }),
        ]);

        await rejectsWithConstraint(
          repos.recipes.replaceIngredients(recipeId, [
            anIngredient({ recipeId, productId: 'b' }),
            anIngredient({ recipeId, productId: 'b' }),
          ]),
        );
        const ingredients = await repos.recipes.getIngredients(recipeId);
        expect(ingredients.map((i) => i.productId)).toEqual(['a']);
      });
    });

    describe('pantryStock', () => {
      it('zapisuje stan per produkt (upsert po productId)', async () => {
        await repos.pantryStock.save(aStock({ productId: 'p1', quantity: 100 }));
        await repos.pantryStock.save(aStock({ productId: 'p1', quantity: 250, lowFlag: true }));
        await repos.pantryStock.save(aStock({ productId: 'p2' }));

        expect(await repos.pantryStock.get('p1')).toMatchObject({ quantity: 250, lowFlag: true });
        expect(await repos.pantryStock.list()).toHaveLength(2);
      });
    });

    describe('stockMovements (ledger)', () => {
      it('dopisuje ruchy i listuje po produkcie rosnąco po czasie oraz po batchu', async () => {
        await repos.stockMovements.append([
          aMovement({ productId: 'p1', createdAt: 30, batchId: 'b2' }),
          aMovement({ productId: 'p1', createdAt: 10, batchId: 'b1' }),
          aMovement({ productId: 'p2', createdAt: 20, batchId: 'b1' }),
        ]);

        const p1 = await repos.stockMovements.listByProduct('p1');
        expect(p1.map((m) => m.createdAt)).toEqual([10, 30]);
        const b1 = await repos.stockMovements.listByBatch('b1');
        expect(b1.map((m) => m.productId)).toEqual(['p1', 'p2']);
      });

      it('partia z duplikatem id nie zapisuje niczego', async () => {
        const existing = aMovement({ productId: 'p1' });
        await repos.stockMovements.append([existing]);

        await rejectsWithConstraint(
          repos.stockMovements.append([aMovement({ productId: 'p1' }), existing]),
        );
        expect(await repos.stockMovements.listByProduct('p1')).toEqual([existing]);
      });
    });

    describe('weekPlans', () => {
      it('znajduje plan po weekStart i zarządza pozycjami', async () => {
        const plan = aWeekPlan({ weekStart: '2027-01-11' });
        await repos.weekPlans.save(plan);
        const item = aWeekPlanItem({ weekPlanId: plan.id, recipeId: 'r1' });
        await repos.weekPlans.saveItem(item);
        await repos.weekPlans.saveItem(aWeekPlanItem({ weekPlanId: plan.id, recipeId: 'r2' }));
        await repos.weekPlans.saveItem({ ...item, portionsDone: 2 });

        expect(await repos.weekPlans.getByWeekStart('2027-01-11')).toEqual(plan);
        expect(await repos.weekPlans.getById(plan.id)).toEqual(plan);
        expect(await repos.weekPlans.listItems(plan.id)).toHaveLength(2);

        expect(await repos.weekPlans.getItem(item.id)).toEqual({ ...item, portionsDone: 2 });

        await repos.weekPlans.deleteItem(item.id);
        expect(await repos.weekPlans.getItem(item.id)).toBeUndefined();
        const items = await repos.weekPlans.listItems(plan.id);
        expect(items.map((i) => i.recipeId)).toEqual(['r2']);
      });

      it('listAfter zwraca plany późniejszych tygodni rosnąco', async () => {
        const plans = ['2027-02-15', '2027-02-01', '2027-02-08', '2027-01-25'].map((weekStart) =>
          aWeekPlan({ weekStart }),
        );
        for (const plan of plans) await repos.weekPlans.save(plan);

        const after = await repos.weekPlans.listAfter('2027-02-01');

        expect(after.map((p) => p.weekStart)).toEqual(['2027-02-08', '2027-02-15']);
      });

      it('jeden plan na tydzień i jeden przepis raz w planie', async () => {
        await repos.weekPlans.save(aWeekPlan({ weekStart: '2027-01-18' }));
        await rejectsWithConstraint(repos.weekPlans.save(aWeekPlan({ weekStart: '2027-01-18' })));

        await repos.weekPlans.saveItem(aWeekPlanItem({ weekPlanId: 'p', recipeId: 'r' }));
        await rejectsWithConstraint(
          repos.weekPlans.saveItem(aWeekPlanItem({ weekPlanId: 'p', recipeId: 'r' })),
        );
      });
    });

    describe('shoppingChecks', () => {
      it('listuje odhaczenia planu, jeden produkt raz na plan', async () => {
        const check = aShoppingCheck({ weekPlanId: 'w1', productId: 'p1', checkedAt: 5 });
        await repos.shoppingChecks.save(check);
        await repos.shoppingChecks.save(aShoppingCheck({ weekPlanId: 'w2', productId: 'p1' }));

        expect(await repos.shoppingChecks.listByPlan('w1')).toEqual([check]);
        await rejectsWithConstraint(
          repos.shoppingChecks.save(aShoppingCheck({ weekPlanId: 'w1', productId: 'p1' })),
        );
      });

      it('zapisuje flagi ręcznej pozycji i usuwa pozycję po id', async () => {
        const manual = aShoppingCheck({
          weekPlanId: 'w1',
          productId: 'p2',
          packages: 2,
          packagesEdited: true,
          manual: true,
        });
        const other = aShoppingCheck({ weekPlanId: 'w1', productId: 'p3' });
        await repos.shoppingChecks.save(manual);
        await repos.shoppingChecks.save(other);
        expect(await repos.shoppingChecks.listByPlan('w1')).toContainEqual(manual);

        await repos.shoppingChecks.delete(manual.id);

        expect(await repos.shoppingChecks.listByPlan('w1')).toEqual([other]);
      });
    });

    describe('settings', () => {
      it('zapisuje i odczytuje typowane wartości', async () => {
        expect(await repos.settings.get('lastBackupAt')).toBeUndefined();
        const targets = { kcal: 2500, protein: 190, carbs: 250, fat: 80 };
        await repos.settings.set('macroTargets', targets);
        await repos.settings.set('lastBackupAt', 123);

        expect(await repos.settings.get('macroTargets')).toEqual(targets);
        expect(await repos.settings.get('lastBackupAt')).toBe(123);
      });
    });

    describe('exercises', () => {
      it('zapisuje, czyta po id i slug, listuje aktywne po polsku; slug unikalny', async () => {
        const row = anExercise({ slug: 'wioslowanie', name: 'Wiosłowanie', note: 'bark' });
        const old = anExercise({ name: 'Stare', archivedAt: 1 });
        const lunge = anExercise({ name: 'Łydki' });
        for (const e of [row, old, lunge]) await repos.exercises.save(e);

        expect(await repos.exercises.getById(row.id)).toEqual(row);
        expect(await repos.exercises.getBySlug('wioslowanie')).toEqual(row);
        expect(await repos.exercises.list()).toEqual([lunge, row]);
        expect(await repos.exercises.list({ includeArchived: true })).toHaveLength(3);
        await rejectsWithConstraint(repos.exercises.save(anExercise({ slug: 'wioslowanie' })));
      });
    });

    describe('workoutTemplates', () => {
      it('listuje aktywne szablony w kolejności planu, z ćwiczeniami', async () => {
        const target = { sets: 3, repMin: 6, repMax: 10 };
        const second = aWorkoutTemplate({ position: 1 });
        const first = aWorkoutTemplate({
          position: 0,
          exercises: [
            { id: 'b', exerciseId: 'przysiad', target },
            { id: 'a', exerciseId: 'uginanie', target },
          ],
        });
        const old = aWorkoutTemplate({ position: 2, archivedAt: 1 });
        for (const t of [second, first, old]) await repos.workoutTemplates.save(t);

        expect(await repos.workoutTemplates.list()).toEqual([first, second]);
        expect(await repos.workoutTemplates.list({ includeArchived: true })).toHaveLength(3);
        expect(await repos.workoutTemplates.getById(old.id)).toEqual(old);
      });
    });

    describe('workouts', () => {
      it('zwraca trening w toku i listuje od najnowszego', async () => {
        const old = aWorkout({ startedAt: 10, finishedAt: 20 });
        const recent = aWorkout({ startedAt: 30, finishedAt: 40 });
        const active = aWorkout({ startedAt: 50 });
        await repos.workouts.save(recent);
        await repos.workouts.save(old);
        expect(await repos.workouts.getActive()).toBeUndefined();

        await repos.workouts.save(active);

        expect(await repos.workouts.getActive()).toEqual(active);
        expect(await repos.workouts.list()).toEqual([active, recent, old]);
        expect(await repos.workouts.getById(old.id)).toEqual(old);

        await repos.workouts.delete(active.id);
        expect(await repos.workouts.getActive()).toBeUndefined();
        expect(await repos.workouts.list()).toEqual([recent, old]);
      });

      it('serie: po treningu i po ćwiczeniu w kolejności zapisu, edycja i usunięcie', async () => {
        const later = aWorkoutSet({ workoutId: 'w1', exerciseId: 'e1', createdAt: 2 });
        const earlier = aWorkoutSet({ workoutId: 'w1', exerciseId: 'e2', createdAt: 1 });
        const next = aWorkoutSet({ workoutId: 'w2', exerciseId: 'e1', createdAt: 3 });
        for (const s of [next, later, earlier]) await repos.workouts.saveSet(s);
        expect(await repos.workouts.listSets('w1')).toEqual([earlier, later]);
        expect(await repos.workouts.listSetsByExercise('e1')).toEqual([later, next]);

        await repos.workouts.saveSet({ ...later, reps: 7 });
        await repos.workouts.deleteSet(earlier.id);

        expect(await repos.workouts.listSets('w1')).toEqual([{ ...later, reps: 7 }]);
      });
    });

    describe('activities', () => {
      it('listuje od najnowszej daty; zapis, odczyt i usunięcie', async () => {
        const old = anActivity({ id: 'a', date: '2026-12-01' });
        const first = anActivity({ id: 'b', date: '2026-12-22' });
        const second = anActivity({ id: 'c', date: '2026-12-22', note: 'mecz' });
        for (const a of [first, old, second]) await repos.activities.save(a);
        expect(await repos.activities.list()).toEqual([second, first, old]);
        expect(await repos.activities.getById('c')).toEqual(second);

        await repos.activities.delete('b');
        expect(await repos.activities.list()).toEqual([second, old]);
      });
    });

    describe('backup', () => {
      const fullDatabase = () => {
        const product = aProduct({ slug: 'ryz' });
        const recipe = aRecipe({ slug: 'owsianka' });
        const plan = aWeekPlan();
        const exercise = anExercise();
        const target = { sets: 3, repMin: 8, repMax: 12 };
        const template = aWorkoutTemplate({
          exercises: [{ id: 'te', exerciseId: exercise.id, target }],
        });
        const workout = aWorkout({
          templateId: template.id,
          entries: [{ id: 'entry', exerciseId: exercise.id, target }],
        });
        return {
          products: [product],
          recipes: [recipe],
          recipeIngredients: [anIngredient({ recipeId: recipe.id, productId: product.id })],
          pantryStock: [aStock({ productId: product.id })],
          stockMovements: [aMovement({ productId: product.id })],
          weekPlans: [plan],
          weekPlanItems: [aWeekPlanItem({ weekPlanId: plan.id, recipeId: recipe.id })],
          shoppingChecks: [aShoppingCheck({ weekPlanId: plan.id, productId: product.id })],
          settings: [{ key: 'mealsPerDay' as const, value: 4 }],
          exercises: [exercise],
          workoutTemplates: [template],
          workouts: [workout],
          workoutSets: [
            aWorkoutSet({ workoutId: workout.id, entryId: 'entry', exerciseId: exercise.id }),
          ],
          activities: [anActivity()],
        };
      };

      it('replaceAll zastępuje całą bazę, readAll zwraca wszystkie tabele', async () => {
        await repos.products.save(aProduct({ slug: 'stary' }));
        await repos.settings.set('lastBackupAt', 1);
        const data = fullDatabase();

        await repos.backup.replaceAll(data);

        expect(await repos.backup.readAll()).toEqual(data);
        expect(await repos.products.getBySlug('stary')).toBeUndefined();
        expect(await repos.settings.get('lastBackupAt')).toBeUndefined();
      });

      it('replaceAll z duplikatem klucza odrzuca całość, dane bez zmian', async () => {
        const before = fullDatabase();
        await repos.backup.replaceAll(before);
        const data = fullDatabase();
        const duplicate = aProduct({ slug: data.products[0]?.slug ?? '' });

        await rejectsWithConstraint(
          repos.backup.replaceAll({ ...data, products: [...data.products, duplicate] }),
        );

        expect(await repos.backup.readAll()).toEqual(before);
      });

      it('migrate dla bieżącej wersji schematu zwraca dane bez zmian', async () => {
        const data = { products: [aProduct()] };
        expect(await repos.backup.migrate(repos.backup.schemaVersion, data)).toEqual(data);
      });
    });

    describe('unitOfWork', () => {
      it('utrwala zapisy z wielu tabel i zwraca wynik', async () => {
        const result = await repos.unitOfWork.run(async () => {
          await repos.stockMovements.append([aMovement({ productId: 'p1', delta: 200 })]);
          await repos.pantryStock.save(aStock({ productId: 'p1', quantity: 200 }));
          return 'ok';
        });

        expect(result).toBe('ok');
        expect(await repos.stockMovements.listByProduct('p1')).toHaveLength(1);
        expect((await repos.pantryStock.get('p1'))?.quantity).toBe(200);
      });

      it('gdy jeden zapis się nie powiedzie, żadna zmiana nie zostaje zapisana', async () => {
        await repos.products.save(aProduct({ slug: 'mleko' }));

        await rejectsWithConstraint(
          repos.unitOfWork.run(async () => {
            await repos.stockMovements.append([aMovement({ productId: 'p1' })]);
            await repos.pantryStock.save(aStock({ productId: 'p1' }));
            await repos.products.save(aProduct({ slug: 'mleko' }));
          }),
        );

        expect(await repos.stockMovements.listByProduct('p1')).toEqual([]);
        expect(await repos.pantryStock.get('p1')).toBeUndefined();
        expect(await repos.products.list()).toHaveLength(1);
      });

      it('wycofuje zmiany także przy błędzie aplikacji', async () => {
        await expect(
          repos.unitOfWork.run(async () => {
            await repos.pantryStock.save(aStock({ productId: 'p1' }));
            throw new Error('przerwano');
          }),
        ).rejects.toThrow('przerwano');

        expect(await repos.pantryStock.get('p1')).toBeUndefined();
      });
    });
  });
}
