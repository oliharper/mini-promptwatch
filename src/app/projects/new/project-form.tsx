"use client";

import { useActionState } from "react";
import { Button, Input } from "../../components.tsx";
import { createProjectAction } from "../actions.ts";

export function ProjectForm() {
  const [state, formAction, pending] = useActionState(createProjectAction, {});

  return (
    <form action={formAction} className="grid max-w-md gap-3">
      <label className="grid gap-1">
        Brand name
        <Input name="brandName" defaultValue={state.values?.brandName} />
      </label>
      {state.errors?.brandName && (
        <p role="alert" className="text-red-700">
          {state.errors.brandName[0]}
        </p>
      )}

      {/* type="text", not "url": the browser would reject "promptwatch.com" without https:// */}
      <label className="grid gap-1">
        Website
        <Input
          name="websiteUrl"
          inputMode="url"
          placeholder="promptwatch.com"
          defaultValue={state.values?.websiteUrl}
        />
      </label>
      {state.errors?.websiteUrl && (
        <p role="alert" className="text-red-700">
          {state.errors.websiteUrl[0]}
        </p>
      )}

      <div>
        <Button type="submit" disabled={pending}>
          Create project
        </Button>
      </div>
    </form>
  );
}
