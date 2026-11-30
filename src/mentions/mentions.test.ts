import { expect, test } from "vitest";
import { trackedModels } from "#runs/models.ts";
import { isNamed, visibility } from "./mentions.ts";

const [gpt, gemini] = trackedModels;
const GPT = gpt.id;
const GEMINI = gemini.id;

test("a name matches in any case and with any single separator between its parts", () => {
  for (const text of ["Try OtterlyAI.", "Try Otterly.AI.", "Try otterly ai.", "Try Otterly-AI."]) {
    expect(isNamed(text, "Otterly.AI")).toBe(true);
  }
  expect(isNamed("Profound’s pricing is custom.", "Profound")).toBe(true);
});

test("a name inside a longer word does not match", () => {
  expect(isNamed("Promptwatcher is a different tool.", "Promptwatch")).toBe(false);
  expect(isNamed("Use Otterly for this.", "Otterly.AI")).toBe(false);
});

test("a brand counts as named when the answer uses any of its names", () => {
  expect(isNamed("Peec is cheaper.", "Peec AI")).toBe(false);
  expect(isNamed("Peec is cheaper.", "Peec AI", "Peec")).toBe(true);
  expect(isNamed("Prompt Watch tracks ChatGPT.", "Promptwatch", "Prompt Watch")).toBe(true);
});

test("a name that appears only in links does not match", () => {
  expect(isNamed("See ([peec.ai](https://peec.ai/pricing)).", "Peec AI")).toBe(false);
  expect(isNamed("See https://otterly.ai/blog/promptwatch-alternatives", "Promptwatch")).toBe(
    false,
  );
  expect(isNamed("Peec AI ([peec.ai](https://peec.ai/pricing))", "Peec AI")).toBe(true);
});

test("visibility counts per model only the answers received, not failed or waiting ones", () => {
  expect(
    visibility(
      [
        { trackedModel: GPT, status: "done", text: "Use Acme." },
        { trackedModel: GPT, status: "done", text: "Use Other." },
        { trackedModel: GPT, status: "failed", text: null },
        { trackedModel: GEMINI, status: "done", text: "Use Acme Labs or Rival." },
        { trackedModel: GEMINI, status: "pending", text: null },
      ],
      { brandName: "Acme Labs", otherNames: ["Acme"], competitors: ["Rival"] },
    ),
  ).toEqual([
    {
      name: "Acme Labs",
      perModel: [
        { model: gpt, named: 1, answered: 2 },
        { model: gemini, named: 1, answered: 1 },
      ],
      total: { named: 2, answered: 3 },
    },
    {
      name: "Rival",
      perModel: [
        { model: gpt, named: 0, answered: 2 },
        { model: gemini, named: 1, answered: 1 },
      ],
      total: { named: 1, answered: 3 },
    },
  ]);
});
