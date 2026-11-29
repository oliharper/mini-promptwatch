"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  addPrompt,
  competitorsInput,
  createProject,
  deletePrompt,
  otherNamesInput,
  projectInput,
  promptInput,
  updateCompetitors,
  updateOtherNames,
  updatePrompt,
} from "#projects/projects.ts";
import { startRun } from "#runs/runs.ts";

// React resets a form after every submit, so a rejected submit returns what was typed.
export type FormState = {
  errors?: Partial<Record<string, string[]>>;
  values?: Record<string, string>;
};

function formValues(formData: FormData) {
  const values: Record<string, string> = {};
  for (const [key, value] of formData) if (typeof value === "string") values[key] = value;
  return values;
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

export async function updateOtherNamesAction(
  projectId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = otherNamesInput.safeParse(values);
  if (!parsed.success) return { values, errors: z.flattenError(parsed.error).fieldErrors };

  await updateOtherNames(projectId, parsed.data);
  refresh();
  return {};
}

export async function updateCompetitorsAction(
  projectId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = competitorsInput.safeParse(values);
  if (!parsed.success) return { values, errors: z.flattenError(parsed.error).fieldErrors };

  await updateCompetitors(projectId, parsed.data);
  refresh();
  return {};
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

export async function startRunAction(projectId: string) {
  const runId = await startRun(projectId);
  if (runId) redirect(`/projects/${projectId}/runs/${runId}`);
  refresh();
}
