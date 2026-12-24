import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes, Ref } from "react";
import { cn } from "@/utils/cn";

const variants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-sm border text-label-md transition-colors disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "border-transparent bg-primary-container text-on-primary-container hover:brightness-110",
        secondary:
          "border-outline-variant bg-surface-high text-on-surface hover:bg-surface-highest",
        ghost:
          "border-transparent text-on-surface-variant hover:bg-surface-highest hover:text-on-surface",
      },
      size: { md: "h-7 px-3", lg: "h-9 px-4 text-label-lg", icon: "size-7" },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export function Button({
  className,
  variant,
  size,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof variants> & { ref?: Ref<HTMLButtonElement> }) {
  return (
    <button
      type="button"
      className={cn(variants({ variant, size }), className)}
      {...props}
    />
  );
}
