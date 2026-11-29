import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client.ts";
import { projects, prompts } from "./schema.ts";

const websiteUrl = z
  .string()
  .trim()
  .transform((value) => (/^https?:\/\//i.test(value) ? value : `https://${value}`))
  .pipe(z.url({ hostname: z.regexes.domain, error: "Enter a website address" }));

const hasLetterOrDigit = /[\p{L}\p{N}]/u;

const nameList = (tooMany: string) =>
  z
    .string()
    .transform((value) => [
      ...new Set(
        value
          .split(",")
          .map((name) => name.trim())
          .filter((name) => hasLetterOrDigit.test(name)),
      ),
    ])
    .pipe(z.array(z.string().max(100)).max(10, tooMany));

const otherNames = nameList("Enter at most 10 other names");
const competitors = nameList("Enter at most 10 competitors");

export const projectInput = z.object({
  brandName: z.string().trim().regex(hasLetterOrDigit, "Enter the brand name").max(100),
  websiteUrl,
  otherNames,
  competitors,
});

export const otherNamesInput = z.object({ otherNames });
export const competitorsInput = z.object({ competitors });

export const promptInput = z.object({
  text: z.string().trim().min(1, "Enter a question").max(500),
});

type ProjectInput = z.infer<typeof projectInput>;
type OtherNamesInput = z.infer<typeof otherNamesInput>;
type CompetitorsInput = z.infer<typeof competitorsInput>;
type PromptInput = z.infer<typeof promptInput>;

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

export async function updateOtherNames(id: string, input: OtherNamesInput) {
  await db.update(projects).set(input).where(eq(projects.id, id));
}

export async function updateCompetitors(id: string, input: CompetitorsInput) {
  await db.update(projects).set(input).where(eq(projects.id, id));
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
