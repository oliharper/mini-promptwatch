import { trackedModels } from "#runs/models.ts";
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

type Brand = { name: string; otherNames?: string[] };

type Answer = Pick<typeof answers.$inferSelect, "trackedModel" | "status" | "text">;

export function visibility(runAnswers: Answer[], brands: Brand[]) {
  const answeredByModel = trackedModels.map((model) =>
    runAnswers.filter((answer) => answer.trackedModel === model.id && answer.status === "done"),
  );
  return brands.map(({ name, otherNames = [] }) => ({
    name,
    perModel: answeredByModel.map((answered) => ({
      named: answered.filter((answer) => isNamed(answer.text ?? "", name, ...otherNames)).length,
      answered: answered.length,
    })),
  }));
}

export type BrandVisibility = ReturnType<typeof visibility>[number];
