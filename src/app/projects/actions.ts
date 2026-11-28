"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  addPrompt,
  createProject,
  deletePrompt,
  projectInput,
  promptInput,
  updatePrompt,
} from "../../projects/projects.ts";
import { startRun } from "../../runs/runs.ts";

// After a rejected submit the form shows the errors and keeps what the user typed,
// because React clears the fields after every submit.
export type FormState = {
  errors?: Partial<Record<string, string[]>>;
  values?: Record<string, string>;
};

// Our forms only have text fields, so every value is a string.
function formValues(formData: FormData) {
  return Object.fromEntries(formData) as Record<string, string>;
}

export async function createProjectAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = projectInput.safeParse(values);
  if (!parsed.success) return { values, errors: z.flattenError(parsed.error).fieldErrors };

  const id = await createProject(parsed.data);
  redirect(`/projects/${id}`);
}

export async function addPromptAction(
  projectId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = promptInput.safeParse(values);
  if (!parsed.success) return { values, errors: z.flattenError(parsed.error).fieldErrors };

  await addPrompt(projectId, parsed.data);
  refresh();
  return {};
}

export async function updatePromptAction(
  id: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = promptInput.safeParse(values);
  if (!parsed.success) return { values, errors: z.flattenError(parsed.error).fieldErrors };

  await updatePrompt(id, parsed.data);
  refresh();
  return {};
}

export async function deletePromptAction(id: string) {
  await deletePrompt(id);
  refresh();
}

// Opens the new run, or the one still in progress. A project without prompts has nothing to run.
export async function startRunAction(projectId: string) {
  const runId = await startRun(projectId);
  if (runId) redirect(`/projects/${projectId}/runs/${runId}`);
  refresh();
}
