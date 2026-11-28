"use client";

import { useActionState } from "react";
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
    <form action={formAction}>
      <input
        name="text"
        aria-label={label}
        defaultValue={state.values?.text ?? text}
        required
        maxLength={500}
      />
      <button type="submit" disabled={pending}>
        {submitLabel}
      </button>
      {deleteAction && (
        <button type="submit" formAction={deleteAction} formNoValidate disabled={pending}>
          Delete
        </button>
      )}
      {state.errors?.text && <p role="alert">{state.errors.text[0]}</p>}
    </form>
  );
}
