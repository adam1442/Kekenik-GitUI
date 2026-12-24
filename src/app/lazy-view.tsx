import { lazy, useState, type ComponentType, type JSX } from "react";

export interface LazyView {
  (): JSX.Element;
  preload: () => Promise<unknown>;
}

/**
 * A screen whose code is loaded the first time it is shown, to keep startup
 * small. Once loaded it renders directly, without a loading frame.
 */
export function lazyView(load: () => Promise<ComponentType>): LazyView {
  let loaded: ComponentType | null = null;
  const fetch = () => load().then((view) => (loaded = view));
  const Deferred = lazy(() => fetch().then((view) => ({ default: view })));
  function View() {
    // Fixed for the life of this instance: swapping types would lose its state.
    const [Component] = useState(() => loaded ?? Deferred);
    return <Component />;
  }
  return Object.assign(View, { preload: fetch });
}
