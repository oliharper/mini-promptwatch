"use client";

import { useActionState } from "react";
import { createProjectAction } from "../actions.ts";

export function ProjectForm() {
  const [state, formAction, pending] = useActionState(createProjectAction, {});

  return (
    <form action={formAction}>
      <label>
        Brand name
        <input name="brandName" defaultValue={state.values?.brandName} required maxLength={100} />
      </label>
      {state.errors?.brandName && <p role="alert">{state.errors.brandName[0]}</p>}

      {/* type="text", not "url": the browser would reject "promptwatch.com" without https:// */}
      <label>
        Website
        <input
          name="websiteUrl"
          inputMode="url"
          placeholder="promptwatch.com"
          defaultValue={state.values?.websiteUrl}
          required
        />
      </label>
      {state.errors?.websiteUrl && <p role="alert">{state.errors.websiteUrl[0]}</p>}

      <button type="submit" disabled={pending}>
        Create project
      </button>
    </form>
  );
}
