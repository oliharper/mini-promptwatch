"use client";

import * as stylex from "@stylexjs/stylex";
import { useActionState } from "react";
import { ui } from "../../ui.ts";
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
    <form action={formAction} {...stylex.props(styles.form)}>
      <input
        name="text"
        aria-label={label}
        defaultValue={state.values?.text ?? text}
        {...stylex.props(ui.input)}
      />
      <button type="submit" disabled={pending} {...stylex.props(ui.button)}>
        {submitLabel}
      </button>
      {deleteAction && (
        <button
          type="submit"
          formAction={deleteAction}
          disabled={pending}
          {...stylex.props(ui.button, ui.secondaryButton)}
        >
          Delete
        </button>
      )}
      {state.errors?.text && (
        <p role="alert" {...stylex.props(ui.error, styles.error)}>
          {state.errors.text[0]}
        </p>
      )}
    </form>
  );
}

const styles = stylex.create({
  form: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
  error: {
    flexBasis: "100%",
  },
});
