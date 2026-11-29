import { trackedModels } from "../runs/models.ts";
import type { answers } from "../runs/schema.ts";

const LINKS = /\[[^\]]*\]\([^)]*\)|https?:\/\/\S+/g;

export function isNamed(text: string, name: string) {
  const parts = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${parts.join("[^\\p{L}\\p{N}]?")}(?![\\p{L}\\p{N}])`,
    "iu",
  );
  return pattern.test(text.replace(LINKS, " "));
}

type Answer = Pick<typeof answers.$inferSelect, "trackedModel" | "status" | "text">;

export function visibility(runAnswers: Answer[], names: string[]) {
  const answeredByModel = trackedModels.map((model) =>
    runAnswers.filter((answer) => answer.trackedModel === model.id && answer.status === "done"),
  );
  return names.map((name) => ({
    name,
    perModel: answeredByModel.map((answered) => ({
      named: answered.filter((answer) => isNamed(answer.text ?? "", name)).length,
      answered: answered.length,
    })),
  }));
}
