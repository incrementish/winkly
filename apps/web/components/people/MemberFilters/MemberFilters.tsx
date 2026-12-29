import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Mars,
  NonBinary,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  UsersRound,
  Venus,
  type LucideIcon,
} from "lucide-react";
import { useGridNavigation } from "../../../src/gridNavigation";
import { AgeFilter } from "../AgeFilter/AgeFilter";
import { FloatingPanel } from "../../ui/FloatingPanel/FloatingPanel";

export type MemberCategory =
  "Woman" | "Man" | "Non-binary" | "Other" | "Moderators";
export const memberCategoryIcons: Record<MemberCategory, LucideIcon> = {
  Woman: Venus,
  Man: Mars,
  "Non-binary": NonBinary,
  Other: UserRound,
  Moderators: ShieldCheck,
};
export const allMemberCategories: MemberCategory[] = [
  "Woman",
  "Man",
  "Non-binary",
  "Other",
  "Moderators",
];

function CategoryOption({ children }: { children: ReactNode }) {
  return (
    <label className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg p-2 text-label text-text-primary hover:bg-surface-tab [&_input]:m-0 [&_input]:size-4 [&_input]:shrink-0 [&_input]:accent-focus-ring">
      {children}
    </label>
  );
}

export function MemberFilters({
  selectedCategories,
  onCategoriesChange,
  ageRange,
  onAgeRangeChange,
  categoryLabels: labelOverrides,
  categoryIcons: iconOverrides,
  extraActive = false,
  children,
}: {
  selectedCategories: MemberCategory[];
  onCategoriesChange: (categories: MemberCategory[]) => void;
  ageRange: [number, number];
  onAgeRangeChange: (range: [number, number]) => void;
  categoryLabels?: Partial<Record<MemberCategory, string>>;
  categoryIcons?: Partial<Record<MemberCategory, LucideIcon>>;
  extraActive?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const categoryLabels: Record<MemberCategory, string> = {
    Woman: t("woman"),
    Man: t("man"),
    "Non-binary": t("nonBinary"),
    Other: t("other"),
    Moderators: t("moderators"),
    ...labelOverrides,
  };
  const keys = useGridNavigation();
  return (
    <Popover className="flex justify-end">
      <PopoverButton className="inline-flex items-center gap-inline-compact rounded-lg border-0 bg-surface-tab px-inline-loose py-2 text-label! font-semibold! text-text-tab hover:bg-surface-hover data-open:bg-surface-hover [&:focus-visible:not([data-focus])]:outline-none!">
        <SlidersHorizontal size={16} aria-hidden="true" />
        {t("filters")}
        {(selectedCategories.length !== allMemberCategories.length ||
          ageRange[0] !== 18 ||
          ageRange[1] !== 78 ||
          extraActive) && (
          <span className="size-status-indicator rounded-full bg-accent">
            <span className="sr-only"> {t("active")}</span>
          </span>
        )}
      </PopoverButton>
      <FloatingPanel>
        <PopoverPanel
          anchor="bottom end"
          className="w-member-filter-panel overflow-auto rounded-xl border border-solid border-border-default bg-surface-raised pt-section-inset shadow-attachment"
        >
          <div className="member-filters grid gap-3 px-5 pb-section-inset">
            <fieldset className="m-0 min-w-0 border-0 p-0 text-caption text-text-muted">
              <legend className="p-0">{t("showPeople")}</legend>
              <div
                ref={keys.ref}
                className="member-category-choices mt-2 grid grid-cols-(--member-filter-columns) gap-0.5"
                role="toolbar"
                aria-label={t("showPeople")}
                onFocus={keys.onFocus}
                onKeyDown={(event) => {
                  if (
                    !event.altKey &&
                    !event.ctrlKey &&
                    !event.metaKey &&
                    !event.shiftKey
                  ) {
                    keys.onKeyDown(event);
                  }
                }}
              >
                <CategoryOption>
                  <input
                    type="checkbox"
                    data-grid-item
                    checked={
                      selectedCategories.length === allMemberCategories.length
                    }
                    ref={(input) => {
                      if (input) {
                        input.indeterminate =
                          selectedCategories.length > 0 &&
                          selectedCategories.length <
                            allMemberCategories.length;
                      }
                    }}
                    onChange={(event) =>
                      onCategoriesChange(
                        event.target.checked ? allMemberCategories : [],
                      )
                    }
                  />
                  <UsersRound
                    className="shrink-0 text-accent"
                    size={16}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 wrap-anywhere">{t("all")}</span>
                </CategoryOption>
                {allMemberCategories.map((name) => {
                  const Icon =
                    iconOverrides?.[name] ?? memberCategoryIcons[name];
                  return (
                    <CategoryOption key={name}>
                      <input
                        type="checkbox"
                        data-grid-item
                        checked={selectedCategories.includes(name)}
                        onChange={(event) =>
                          onCategoriesChange(
                            event.target.checked
                              ? [...selectedCategories, name]
                              : selectedCategories.filter(
                                  (value) => value !== name,
                                ),
                          )
                        }
                      />
                      <Icon
                        className={
                          name === "Moderators"
                            ? "shrink-0 text-moderator"
                            : "shrink-0 text-accent"
                        }
                        size={16}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 wrap-anywhere">
                        {categoryLabels[name]}
                      </span>
                    </CategoryOption>
                  );
                })}
              </div>
            </fieldset>
            <AgeFilter value={ageRange} onChange={onAgeRangeChange} />
            {children}
          </div>
        </PopoverPanel>
      </FloatingPanel>
    </Popover>
  );
}
