import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import RangeSlider, {
  type ReactRangeSliderInputRef,
} from "react-range-slider-input";
import "react-range-slider-input/dist/style.css";

export function AgeFilter({
  value,
  onChange,
}: {
  value: [number, number];
  onChange: (value: [number, number]) => void;
}) {
  const { t } = useTranslation("prototype");
  const sliderRef = useRef<ReactRangeSliderInputRef>(null);

  useLayoutEffect(() => {
    const slider = sliderRef.current;
    if (!slider) return;
    slider.thumb.lower.setAttribute("aria-valuemax", String(value[1]));
    slider.thumb.upper.setAttribute("aria-valuemin", String(value[0] + 2));
    slider.thumb.upper.setAttribute("aria-valuemax", "80");
    slider.thumb.upper.setAttribute("aria-valuenow", String(value[1] + 2));
    slider.thumb.upper.setAttribute("aria-valuetext", String(value[1] + 2));
  }, [value]);

  return (
    <div
      className="age-filters grid gap-3.5 px-2.5 pb-2 [&_.range-slider]:h-1.5! [&_.range-slider]:bg-surface-selected! [&_.range-slider\_\_range]:bg-age-filter-range! [&_[role=slider]]:size-section-inset! [&_[role=slider]]:bg-age-filter-thumb! [&_[role=slider]:focus-visible]:shadow-age-filter-focus!"
      onKeyDownCapture={(event) => {
        if (!(event.target instanceof HTMLElement)) return;
        const lower = event.target.hasAttribute("data-lower");
        const upper = event.target.hasAttribute("data-upper");
        if (!lower && !upper) return;
        const direction =
          event.key === "ArrowRight" || event.key === "ArrowUp"
            ? 1
            : event.key === "ArrowLeft" || event.key === "ArrowDown"
              ? -1
              : 0;
        if (!direction && event.key !== "Home" && event.key !== "End") return;
        event.preventDefault();
        event.stopPropagation();
        if (lower) {
          const next =
            event.key === "Home"
              ? 18
              : event.key === "End"
                ? value[1]
                : value[0] + direction;
          onChange([Math.max(18, Math.min(value[1], next)), value[1]]);
        } else {
          const next =
            event.key === "Home"
              ? value[0]
              : event.key === "End"
                ? 78
                : value[1] + direction;
          onChange([value[0], Math.max(value[0], Math.min(78, next))]);
        }
      }}
    >
      <div className="age-filter-label flex justify-between text-xs text-text-muted">
        <span>{t("age")}</span>
        <span>
          {value[0]}–{value[1] + 2}
        </span>
      </div>
      <RangeSlider
        ref={sliderRef}
        min={18}
        max={78}
        step={1}
        value={value}
        ariaLabel={[t("minimumAge"), t("maximumAge")]}
        rangeSlideDisabled
        onInput={onChange}
      />
    </div>
  );
}
