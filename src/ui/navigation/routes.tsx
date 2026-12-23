import type { ComponentType } from 'react';
import type { RouteObject } from 'react-router';
import { ScreenError } from '../errors/ScreenError';
import { AppLayout } from './AppLayout';
import { StartRedirect } from './StartRedirect';
import { allTabs, type TabId } from './tabs';

/** Ekrany zakładek + ekrany podrzędne (otwierane z zakładki, zakładka zostaje podświetlona). */
export type ScreenMap = Readonly<
  Record<TabId, ComponentType> & {
    activityForm: ComponentType;
    archive: ComponentType;
    backup: ComponentType;
    exerciseDetails: ComponentType;
    exerciseForm: ComponentType;
    import: ComponentType;
    muscleBalance: ComponentType;
    pastWorkout: ComponentType;
    productForm: ComponentType;
    productHistory: ComponentType;
    recipeDetails: ComponentType;
    recipeForm: ComponentType;
    stockCheck: ComponentType;
    targets: ComponentType;
    templateForm: ComponentType;
    workoutHistory: ComponentType;
  }
>;

/** Każdy ekran ma własny `errorElement`, więc błąd jednego ekranu nie wyłącza paska zakładek. */
export function buildRoutes(screens: ScreenMap): RouteObject[] {
  return [
    {
      path: '/',
      element: <AppLayout />,
      errorElement: <ScreenError />,
      children: [
        { index: true, element: <StartRedirect /> },
        ...allTabs.map(({ id, path }): RouteObject => {
          const Screen = screens[id];
          return { path, element: <Screen />, errorElement: <ScreenError /> };
        }),
        { path: '/wiecej/import', element: <screens.import />, errorElement: <ScreenError /> },
        {
          path: '/zakupy/kontrola',
          element: <screens.stockCheck />,
          errorElement: <ScreenError />,
        },
        { path: '/wiecej/archiwum', element: <screens.archive />, errorElement: <ScreenError /> },
        { path: '/wiecej/kopia', element: <screens.backup />, errorElement: <ScreenError /> },
        { path: '/wiecej/cele', element: <screens.targets />, errorElement: <ScreenError /> },
        ...['/spizarnia/produkt/nowy', '/spizarnia/produkt/:id'].map((path): RouteObject => ({
          path,
          element: <screens.productForm />,
          errorElement: <ScreenError />,
        })),
        {
          path: '/spizarnia/produkt/:id/historia',
          element: <screens.productHistory />,
          errorElement: <ScreenError />,
        },
        ...['/silownia/cwiczenia/nowe', '/silownia/cwiczenia/:id/edycja'].map(
          (path): RouteObject => ({
            path,
            element: <screens.exerciseForm />,
            errorElement: <ScreenError />,
          }),
        ),
        {
          path: '/silownia/cwiczenia/:id',
          element: <screens.exerciseDetails />,
          errorElement: <ScreenError />,
        },
        {
          path: '/silownia/trening/historia',
          element: <screens.workoutHistory />,
          errorElement: <ScreenError />,
        },
        {
          path: '/silownia/trening/historia/:id',
          element: <screens.pastWorkout />,
          errorElement: <ScreenError />,
        },
        {
          path: '/silownia/plan/bilans',
          element: <screens.muscleBalance />,
          errorElement: <ScreenError />,
        },
        ...['/silownia/trening/aktywnosc/nowa', '/silownia/trening/aktywnosc/:id'].map(
          (path): RouteObject => ({
            path,
            element: <screens.activityForm />,
            errorElement: <ScreenError />,
          }),
        ),
        ...['/silownia/plan/nowy', '/silownia/plan/:id'].map((path): RouteObject => ({
          path,
          element: <screens.templateForm />,
          errorElement: <ScreenError />,
        })),
        ...['/przepisy/nowy', '/przepisy/:id/edycja'].map((path): RouteObject => ({
          path,
          element: <screens.recipeForm />,
          errorElement: <ScreenError />,
        })),
        {
          path: '/przepisy/:id',
          element: <screens.recipeDetails />,
          errorElement: <ScreenError />,
        },
        { path: '*', element: <StartRedirect /> },
      ],
    },
  ];
}
