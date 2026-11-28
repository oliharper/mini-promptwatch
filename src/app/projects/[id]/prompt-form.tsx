"use client";

import { useActionState } from "react";
import { button, error, input, secondaryButton } from "../../ui.ts";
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
      <input
        name="text"
        aria-label={label}
        defaultValue={state.values?.text ?? text}
        className={input}
      />
      <button type="submit" disabled={pending} className={button}>
        {submitLabel}
      </button>
      {deleteAction && (
        <button
          type="submit"
          formAction={deleteAction}
          disabled={pending}
          className={secondaryButton}
        >
          Delete
        </button>
      )}
      {state.errors?.text && (
        <p role="alert" className={`${error} basis-full`}>
          {state.errors.text[0]}
        </p>
      )}
    </form>
  );
}
