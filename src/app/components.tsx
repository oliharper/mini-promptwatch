import Link from "next/link";
import type { ComponentProps } from "react";

// Small building blocks shared by the pages. Each one owns its Tailwind classes.

type ButtonProps = ComponentProps<"button"> & { variant?: "primary" | "secondary" };

export function Button({ variant = "primary", ...props }: ButtonProps) {
  return (
    <button
      {...props}
      className={
        variant === "primary"
          ? "cursor-pointer rounded-md border border-neutral-900 bg-neutral-900 px-4 py-2 text-white hover:bg-neutral-700 disabled:opacity-50"
          : "cursor-pointer rounded-md border border-neutral-900 bg-white px-4 py-2 hover:bg-neutral-100 disabled:opacity-50"
      }
    />
  );
}

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className="grow rounded-md border border-neutral-300 px-3 py-2" />;
}

export function TextLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} className="text-blue-700 underline" />;
}
