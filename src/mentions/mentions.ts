import { trackedModels } from "#runs/models.ts";
import type { projects } from "#projects/schema.ts";
import type { answers } from "#runs/schema.ts";

const LINKS = /\[[^\]]*\]\([^)]*\)|https?:\/\/\S+/g;

export function isNamed(text: string, ...names: string[]) {
  const withoutLinks = text.replace(LINKS, " ");
  return names.some((name) => namePattern(name).test(withoutLinks));
}

function namePattern(name: string) {
  const parts = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  return new RegExp(`(?<![\\p{L}\\p{N}])${parts.join("[^\\p{L}\\p{N}]?")}(?![\\p{L}\\p{N}])`, "iu");
}

export function namesBrand(text: string, { brandName, otherNames }: BrandNames) {
  return isNamed(text, brandName, ...otherNames);
}

type BrandNames = Pick<typeof projects.$inferSelect, "brandName" | "otherNames">;

type TrackedBrands = BrandNames & Pick<typeof projects.$inferSelect, "competitors">;

type Answer = Pick<typeof answers.$inferSelect, "trackedModel" | "status" | "text">;

export function visibility(runAnswers: Answer[], project: TrackedBrands) {
  const brands = [
    { name: project.brandName, names: [project.brandName, ...project.otherNames] },
    ...project.competitors.map((name) => ({ name, names: [name] })),
  ];
  const received = runAnswers.filter((answer) => answer.status === "done");
  return brands.map(({ name, names }) => {
    const perModel = trackedModels.map((model) => {
      const answered = received.filter((answer) => answer.trackedModel === model.id);
      const named = answered.filter((answer) => isNamed(answer.text ?? "", ...names));
      return { model, named: named.length, answered: answered.length };
    });
    const total = {
      named: perModel.reduce((sum, { named }) => sum + named, 0),
      answered: perModel.reduce((sum, { answered }) => sum + answered, 0),
    };
    return { name, perModel, total };
  });
}

export type BrandVisibility = ReturnType<typeof visibility>[number];

type PromptAnswer = Answer & Pick<typeof answers.$inferSelect, "promptText">;

export function visibilityByPrompt(runAnswers: PromptAnswer[], project: TrackedBrands) {
  const byPrompt = Map.groupBy(runAnswers, (answer) => answer.promptText);
  return [...byPrompt].map(([prompt, promptAnswers]) => ({
    prompt,
    perModel: trackedModels.map((model) => {
      const answer = promptAnswers.find((each) => each.trackedModel === model.id);
      const text = answer?.text ?? "";
      return {
        model,
        status: answer?.status ?? "pending",
        named: namesBrand(text, project),
        competitors: project.competitors.filter((competitor) => isNamed(text, competitor)),
      };
    }),
  }));
}

export type PromptVisibility = ReturnType<typeof visibilityByPrompt>[number];
