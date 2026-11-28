import Link from "next/link";
import type { ComponentProps } from "react";

// Small building blocks shared by the pages. Each one owns its Tailwind classes.

const buttonVariants = {
  primary: "border-neutral-900 bg-neutral-900 text-white hover:bg-neutral-700",
  secondary: "border-neutral-900 bg-white hover:bg-neutral-100",
};

type ButtonProps = ComponentProps<"button"> & { variant?: keyof typeof buttonVariants };

export function Button({ variant = "primary", ...props }: ButtonProps) {
  return (
    <button
      {...props}
      className={`cursor-pointer rounded-md border px-4 py-2 disabled:opacity-50 ${buttonVariants[variant]}`}
    />
  );
}

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className="grow rounded-md border border-neutral-300 px-3 py-2" />;
}

export function TextLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} className="text-blue-700 underline" />;
}

// Times are shown in UTC: the server renders them and does not know the viewer's time zone.
export function Time({ date }: { date: Date }) {
  const text = date.toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
  return <time dateTime={date.toISOString()}>{text} UTC</time>;
}
