"use client";

import { useActionState } from "react";
import { Button, Input } from "../../components.tsx";
import type { FormState } from "../actions.ts";

type Props = {
  label: string;
  submitLabel: string;
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  deleteAction?: () => Promise<void>;
  text?: string;
};

// One form for both adding a prompt and editing an existing one.
export function PromptForm({ label, submitLabel, action, deleteAction, text = "" }: Props) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="flex flex-wrap gap-2">
      <Input name="text" aria-label={label} defaultValue={state.values?.text ?? text} />
      <Button type="submit" disabled={pending}>
        {submitLabel}
      </Button>
      {deleteAction && (
        <Button type="submit" variant="secondary" formAction={deleteAction} disabled={pending}>
          Delete
        </Button>
      )}
      {state.errors?.text && (
        <p role="alert" className="basis-full text-red-700">
          {state.errors.text[0]}
        </p>
      )}
    </form>
  );
}
