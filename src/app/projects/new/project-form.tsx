"use client";

import * as stylex from "@stylexjs/stylex";
import { useActionState } from "react";
import { ui } from "../../ui.ts";
import { createProjectAction } from "../actions.ts";

export function ProjectForm() {
  const [state, formAction, pending] = useActionState(createProjectAction, {});

  return (
    <form action={formAction} {...stylex.props(styles.form)}>
      <label {...stylex.props(styles.field)}>
        Brand name
        <input
          name="brandName"
          defaultValue={state.values?.brandName}
          {...stylex.props(ui.input)}
        />
      </label>
      {state.errors?.brandName && (
        <p role="alert" {...stylex.props(ui.error)}>
          {state.errors.brandName[0]}
        </p>
      )}

      {/* type="text", not "url": the browser would reject "promptwatch.com" without https:// */}
      <label {...stylex.props(styles.field)}>
        Website
        <input
          name="websiteUrl"
          inputMode="url"
          placeholder="promptwatch.com"
          defaultValue={state.values?.websiteUrl}
          {...stylex.props(ui.input)}
        />
      </label>
      {state.errors?.websiteUrl && (
        <p role="alert" {...stylex.props(ui.error)}>
          {state.errors.websiteUrl[0]}
        </p>
      )}

      <button type="submit" disabled={pending} {...stylex.props(ui.button, styles.submit)}>
        Create project
      </button>
    </form>
  );
}

const styles = stylex.create({
  form: {
    display: "grid",
    gap: 12,
    maxWidth: 420,
  },
  field: {
    display: "grid",
    gap: 4,
  },
  submit: {
    justifySelf: "start",
  },
});
