import {
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from "@headlessui/react";
import { cva, type VariantProps } from "class-variance-authority";
import clsx from "clsx";
import { Check, ChevronDown, Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import {
  FORM_FIELD,
  FORM_SELECT_BUTTON,
  FORM_SELECT_MENU,
  FORM_SELECT_OPTION,
} from "../../../../components/ui/FormControl/styles";
import { ScrollArea } from "../../../../components/layout/ScrollArea/ScrollArea";
import { MENU_ITEM, MENU_SURFACE } from "../../dropdown";

const input = cva("aria-invalid:border-red-500", {
  variants: {
    width: { full: "w-full", short: "w-16 text-center" },
    appearance: {
      default: "control-field",
      profile: `${FORM_FIELD} min-h-11 disabled:cursor-default disabled:opacity-50`,
    },
  },
  defaultVariants: { width: "full", appearance: "default" },
});

interface FieldMetadata {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  invalid?: boolean;
  required?: boolean;
  labelClassName?: string;
}

type FieldProps = Omit<ComponentProps<"input">, "id" | "className"> &
  VariantProps<typeof input> &
  FieldMetadata;

function fieldAttributes(
  { id, hint, error, invalid, required }: FieldMetadata,
  describedBy?: string,
) {
  return {
    id,
    "aria-required": required,
    "aria-invalid": Boolean(error) || invalid,
    "aria-describedby":
      [describedBy, hint || error ? `${id}-hint` : undefined]
        .filter(Boolean)
        .join(" ") || undefined,
  };
}

function FieldLayout({
  id,
  label,
  hint,
  error,
  invalid,
  required,
  labelClassName = "block text-sm font-medium",
  children,
}: FieldMetadata & { children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label
        htmlFor={id}
        className={clsx(
          labelClassName,
          required && "after:ml-1 after:text-red-400 after:content-['*']",
        )}
      >
        {label}
      </label>
      {children}
      {(hint || error) && (
        <p
          id={`${id}-hint`}
          role={error ? "alert" : undefined}
          className={clsx(
            "text-xs",
            invalid || error ? "text-red-300" : "text-neutral-500",
          )}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
}

// A text box with its label, and a hint under it.
export function Field({
  id,
  label,
  hint,
  error,
  invalid,
  required,
  labelClassName,
  width,
  appearance,
  children,
  ...props
}: FieldProps) {
  const { t } = useTranslation();
  const [revealed, setRevealed] = useState(false);
  const password = props.type === "password";
  const RevealIcon = revealed ? EyeOff : Eye;
  const revealLabel = t(
    revealed ? "nickname.hidePassword" : "nickname.showPassword",
  );
  const metadata = {
    id,
    label,
    hint,
    error,
    invalid,
    required,
    labelClassName,
  };
  const control = (
    <input
      {...props}
      type={password && revealed ? "text" : props.type}
      {...fieldAttributes(metadata, props["aria-describedby"])}
      className={clsx(input({ width, appearance }), password && "pr-12")}
    />
  );

  return (
    <FieldLayout {...metadata}>
      {password ? (
        <div className="relative">
          {control}
          <button
            type="button"
            aria-label={revealLabel}
            aria-controls={id}
            aria-pressed={revealed}
            title={revealLabel}
            disabled={props.disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setRevealed((value) => !value)}
            className="absolute inset-y-0 right-1 flex w-9 items-center justify-center rounded text-neutral-400 hover:text-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-default disabled:opacity-40"
          >
            <RevealIcon aria-hidden="true" className="size-5" />
          </button>
        </div>
      ) : (
        control
      )}
      {children}
    </FieldLayout>
  );
}

export function SelectField<Value extends string>({
  id,
  label,
  hint,
  error,
  invalid,
  required,
  labelClassName,
  className,
  appearance = "default",
  value,
  onChange,
  options,
  disabled,
  "aria-describedby": describedBy,
}: FieldMetadata & {
  value: Value;
  onChange: (value: Value) => void;
  options: readonly { value: Value; label: string }[];
  disabled?: boolean;
  className?: string;
  appearance?: "default" | "profile";
  "aria-describedby"?: string;
}) {
  const metadata = {
    id,
    label,
    hint,
    error,
    invalid,
    required,
    labelClassName,
  };
  return (
    <FieldLayout {...metadata}>
      <Listbox value={value} onChange={onChange} disabled={disabled}>
        <ListboxButton
          {...fieldAttributes(metadata, describedBy)}
          className={clsx(
            appearance === "profile"
              ? `${FORM_SELECT_BUTTON} aria-invalid:border-red-500 disabled:opacity-50`
              : "control-field flex w-full items-center justify-between gap-2 text-left aria-invalid:border-red-500",
            className,
          )}
        >
          <span className="truncate">
            {options.find((option) => option.value === value)?.label}
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 text-neutral-400"
          />
        </ListboxButton>
        <ListboxOptions
          anchor={{ to: "bottom start", gap: 4, padding: 8 }}
          modal={false}
          className={`${appearance === "profile" ? FORM_SELECT_MENU : MENU_SURFACE} z-[2147483647] max-h-64 w-(--button-width) min-w-36`}
        >
          <ScrollArea className="max-h-60 overflow-y-auto">
            {options.map((option) => (
              <ListboxOption
                key={option.value}
                value={option.value}
                className={
                  appearance === "profile"
                    ? FORM_SELECT_OPTION
                    : `${MENU_ITEM} group gap-2 px-2 py-1.5`
                }
              >
                <span className="min-w-0 flex-1">{option.label}</span>
                <Check
                  aria-hidden="true"
                  className="invisible size-4 shrink-0 group-data-selected:visible"
                />
              </ListboxOption>
            ))}
          </ScrollArea>
        </ListboxOptions>
      </Listbox>
    </FieldLayout>
  );
}

export function Textarea({
  className = "p-2",
  ...props
}: ComponentProps<"textarea">) {
  return (
    <textarea
      {...props}
      className={clsx(
        "w-full rounded border border-neutral-700 bg-neutral-900 text-sm aria-invalid:border-red-500",
        className,
      )}
    />
  );
}

export function TextareaField({
  id,
  label,
  hint,
  error,
  invalid,
  required,
  labelClassName,
  ...props
}: Omit<ComponentProps<"textarea">, "id"> & FieldMetadata) {
  const metadata = {
    id,
    label,
    hint,
    error,
    invalid,
    required,
    labelClassName,
  };
  return (
    <FieldLayout {...metadata}>
      <Textarea
        {...props}
        {...fieldAttributes(metadata, props["aria-describedby"])}
      />
    </FieldLayout>
  );
}
