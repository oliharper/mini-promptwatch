"use client";

import { useActionState } from "react";
import { Button, Input } from "#app/components.tsx";
import type { FormState } from "#app/projects/actions.ts";

type Props = {
  name: string;
  label: string;
  submitLabel: string;
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  deleteAction?: () => Promise<void>;
  value?: string;
};

export function InlineForm({ name, label, submitLabel, action, deleteAction, value = "" }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const error = state.errors?.[name]?.[0];

  return (
    <form action={formAction} className="flex flex-wrap gap-2">
      <Input name={name} aria-label={label} defaultValue={state.values?.[name] ?? value} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {submitLabel}
      </Button>
      {deleteAction && (
        <Button type="submit" variant="secondary" formAction={deleteAction} disabled={pending}>
          Delete
        </Button>
      )}
      {error && (
        <p role="alert" className="basis-full text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}
