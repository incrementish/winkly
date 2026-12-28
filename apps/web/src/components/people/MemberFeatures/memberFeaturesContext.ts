import { createContext, useContext, type ReactNode } from "react";
import type { MemberRequest } from "../../../memberApi";
import type { MemberSimulation } from "../../../memberSimulation";

export type MemberView =
  | { kind: "blocked" }
  | {
      kind: "profile";
      target: string;
      returnTo?: { target: string; scrollTop: number };
    }
  | { kind: "conversation"; target: string; scrollTop?: number };

export type { MemberDraft } from "../../../memberDrafts";

interface MemberFeatures {
  openProfile: (target: string) => void;
  openConversation: (target: string) => void;
  closeConversation: () => void;
  conversation: ReactNode;
  conversationTarget: string | null;
  openBlocked: () => void;
  request: MemberRequest;
  revision: number;
  chatsRevision: number;
  unread: number;
  mutedPeople: string[];
  setMuted: (target: string, muted: boolean) => void;
  error: string | null;
  canOpenProfile: (target: string) => boolean;
  simulation: MemberSimulation | null;
  simulationActive: boolean;
  simulationFavoritesOnly: boolean;
  guestMode: boolean;
  profileOnly: boolean;
  toggleSimulation?: () => void;
  ownProfile: (facts: ReactNode) => ReactNode;
  profileEditor: ReactNode;
  favoritesRevision: number;
  refreshFavorites: () => void;
}

export const MemberFeaturesContext = createContext<MemberFeatures | null>(null);
export const useOwnProfileFeatures = () => useContext(MemberFeaturesContext);
export const useMemberFeatures = () => {
  const features = useOwnProfileFeatures();
  return features?.profileOnly ? null : features;
};
