import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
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
import { useGridNavigation } from "../../../../../src/gridNavigation";
import { AgeFilter } from "../AgeFilter/AgeFilter";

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

export function MemberFilters({
  selectedCategories,
  onCategoriesChange,
  ageRange,
  onAgeRangeChange,
}: {
  selectedCategories: MemberCategory[];
  onCategoriesChange: (categories: MemberCategory[]) => void;
  ageRange: [number, number];
  onAgeRangeChange: (range: [number, number]) => void;
}) {
  const keys = useGridNavigation();
  return (
    <Popover className="member-filter-control">
      <PopoverButton className="member-filter-button">
        <SlidersHorizontal size={16} aria-hidden="true" />
        Filters
        {(selectedCategories.length !== allMemberCategories.length ||
          ageRange[0] !== 18 ||
          ageRange[1] !== 78) && (
          <span className="filter-active">
            <span className="sr-only"> active</span>
          </span>
        )}
      </PopoverButton>
      <PopoverPanel
        anchor="bottom end"
        className="dropdown-panel member-filter-panel"
      >
        <div className="member-filters grid gap-3 px-5 pb-section-inset">
          <fieldset className="member-categories">
            <legend>Show people</legend>
            <div
              ref={keys.ref}
              className="member-category-choices mt-2 grid grid-cols-2 gap-0.5"
              role="toolbar"
              aria-label="Show people"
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
              <label>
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
                        selectedCategories.length < allMemberCategories.length;
                    }
                  }}
                  onChange={(event) =>
                    onCategoriesChange(
                      event.target.checked ? allMemberCategories : [],
                    )
                  }
                />
                <UsersRound size={16} aria-hidden="true" />
                All
              </label>
              {allMemberCategories.map((name) => {
                const Icon = memberCategoryIcons[name];
                return (
                  <label key={name}>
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
                        name === "Moderators" ? "moderator-badge" : undefined
                      }
                      size={16}
                      aria-hidden="true"
                    />
                    {name}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <AgeFilter value={ageRange} onChange={onAgeRangeChange} />
        </div>
      </PopoverPanel>
    </Popover>
  );
}
