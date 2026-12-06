import clsx from "clsx";
import type { ComponentProps } from "react";

export function PageHeading({ className, ...props }: ComponentProps<"h1">) {
  return <h1 {...props} className={clsx("text-2xl font-bold", className)} />;
}

export function ContentHeading({ className, ...props }: ComponentProps<"h2">) {
  return <h2 {...props} className={clsx("text-xl font-semibold", className)} />;
}

export function SectionHeading({ className, ...props }: ComponentProps<"h3">) {
  return <h3 {...props} className={clsx("text-sm font-semibold", className)} />;
}

export function MutedText({
  size = "sm",
  className,
  ...props
}: ComponentProps<"p"> & { size?: "sm" | "xs" }) {
  return (
    <p
      {...props}
      className={clsx(
        size === "xs" ? "text-xs" : "text-sm",
        "text-neutral-400",
        className,
      )}
    />
  );
}
