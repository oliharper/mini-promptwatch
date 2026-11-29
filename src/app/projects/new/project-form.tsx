"use client";

import { useActionState } from "react";
import { Button, Input } from "#app/components.tsx";
import { createProjectAction } from "#app/projects/actions.ts";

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

      <label className="grid gap-1">
        Other names
        <Input name="otherNames" defaultValue={state.values?.otherNames} />
      </label>
      <p className="text-neutral-500">
        Optional. Other names the models may use for the brand, separated by commas.
      </p>
      {state.errors?.otherNames && (
        <p role="alert" className="text-red-700">
          {state.errors.otherNames[0]}
        </p>
      )}

      {/* Not type="url": the browser would reject "promptwatch.com" without https:// */}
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

      <label className="grid gap-1">
        Competitors
        <Input name="competitors" defaultValue={state.values?.competitors} />
      </label>
      <p className="text-neutral-500">Optional. Brands to compare with, separated by commas.</p>
      {state.errors?.competitors && (
        <p role="alert" className="text-red-700">
          {state.errors.competitors[0]}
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
