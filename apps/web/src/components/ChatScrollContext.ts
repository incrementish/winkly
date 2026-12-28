import { createContext, useCallback, useContext, useRef } from "react";

export const ChatScrollContext = createContext<HTMLElement | null>(null);

export const ChatScrollRegistrationContext = createContext<
  (viewport: HTMLElement | null, previous: HTMLElement | null) => void
>(() => {});

export function useChatScrollRegistration() {
  const register = useContext(ChatScrollRegistrationContext);
  const previous = useRef<HTMLElement | null>(null);
  return useCallback(
    (viewport: HTMLElement | null) => {
      register(viewport, previous.current);
      previous.current = viewport;
    },
    [register],
  );
}
