import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client.ts";
import { projects, prompts } from "./schema.ts";

// People type "promptwatch.com", so a missing scheme gets https:// before the URL check.
const websiteUrl = z
  .string()
  .trim()
  .transform((value) => (/^https?:\/\//i.test(value) ? value : `https://${value}`))
  .pipe(
    z.url({ protocol: /^https?$/, hostname: z.regexes.domain, error: "Enter a website address" }),
  );

export const projectInput = z.object({
  brandName: z.string().trim().min(1, "Enter the brand name").max(100),
  websiteUrl,
});

export const promptInput = z.object({
  text: z.string().trim().min(1, "Enter a question").max(500),
});

export type ProjectInput = z.infer<typeof projectInput>;
export type PromptInput = z.infer<typeof promptInput>;

export async function createProject(input: ProjectInput) {
  const [project] = await db.insert(projects).values(input).returning({ id: projects.id });
  return project.id;
}

export function listProjects() {
  return db.select().from(projects).orderBy(desc(projects.createdAt));
}

export async function getProject(id: string) {
  const [project] = await db.select().from(projects).where(eq(projects.id, id));
  return project;
}

export function listPrompts(projectId: string) {
  return db
    .select()
    .from(prompts)
    .where(eq(prompts.projectId, projectId))
    .orderBy(asc(prompts.createdAt));
}

export async function addPrompt(projectId: string, input: PromptInput) {
  await db.insert(prompts).values({ projectId, ...input });
}

export async function updatePrompt(id: string, input: PromptInput) {
  await db.update(prompts).set(input).where(eq(prompts.id, id));
}

export async function deletePrompt(id: string) {
  await db.delete(prompts).where(eq(prompts.id, id));
}
