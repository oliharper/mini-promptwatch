"use client";

import { useActionState } from "react";
import { button, error, input } from "../../ui.ts";
import { createProjectAction } from "../actions.ts";

export function ProjectForm() {
  const [state, formAction, pending] = useActionState(createProjectAction, {});

  return (
    <form action={formAction} className="grid max-w-md gap-3">
      <label className="grid gap-1">
        Brand name
        <input name="brandName" defaultValue={state.values?.brandName} className={input} />
      </label>
      {state.errors?.brandName && (
        <p role="alert" className={error}>
          {state.errors.brandName[0]}
        </p>
      )}

      {/* type="text", not "url": the browser would reject "promptwatch.com" without https:// */}
      <label className="grid gap-1">
        Website
        <input
          name="websiteUrl"
          inputMode="url"
          placeholder="promptwatch.com"
          defaultValue={state.values?.websiteUrl}
          className={input}
        />
      </label>
      {state.errors?.websiteUrl && (
        <p role="alert" className={error}>
          {state.errors.websiteUrl[0]}
        </p>
      )}

      <button type="submit" disabled={pending} className={`${button} justify-self-start`}>
        Create project
      </button>
    </form>
  );
}
