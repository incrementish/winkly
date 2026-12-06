import { createContext, useContext, type ReactNode } from "react";
import type { JSONContent } from "@tiptap/core";
import type { MemberRequest } from "../memberApi";
import type { MemberSimulation } from "../memberSimulation";

export type MemberView =
  | { kind: "inbox"; reported?: string }
  | { kind: "blocked" }
  | {
      kind: "profile";
      target: string;
      returnTo?: { target: string; scrollTop: number };
    }
  | { kind: "conversation"; target: string; scrollTop?: number };

export type MemberDraft = { text: string; key: string; document?: JSONContent };

interface MemberFeatures {
  openProfile: (target: string) => void;
  openConversation: (target: string) => void;
  closeConversation: () => void;
  conversation: ReactNode;
  conversationTarget: string | null;
  openInbox: () => void;
  openBlocked: () => void;
  request: MemberRequest;
  revision: number;
  unread: number;
  error: string | null;
  canOpenProfile: (target: string) => boolean;
  simulation: MemberSimulation | null;
  simulationActive: boolean;
  simulationFavoritesOnly: boolean;
  guestMode: boolean;
  toggleSimulation?: () => void;
  ownProfile: ReactNode;
  profileEditor: ReactNode;
  favoritesRevision: number;
  refreshFavorites: () => void;
}

export const MemberFeaturesContext = createContext<MemberFeatures | null>(null);
export const useMemberFeatures = () => useContext(MemberFeaturesContext);
