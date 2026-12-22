export type PrototypeNavigation = {
  getPath: () => string;
  push: (path: string) => void;
  replace: (path: string) => void;
  subscribe: (listener: () => void) => () => void;
};

export const browserNavigation: PrototypeNavigation = {
  getPath: () => window.location.pathname,
  push: (path) => {
    if (window.location.pathname !== path)
      window.history.pushState(null, "", path);
  },
  replace: (path) => window.history.replaceState(null, "", path),
  subscribe: (listener) => {
    window.addEventListener("popstate", listener);
    return () => window.removeEventListener("popstate", listener);
  },
};

export function createMemoryNavigation(
  initialPath: string,
): PrototypeNavigation {
  let path = initialPath;
  return {
    getPath: () => path,
    push: (next) => {
      path = next;
    },
    replace: (next) => {
      path = next;
    },
    subscribe: () => () => {},
  };
}
