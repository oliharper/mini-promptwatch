import type { RunCost, Step } from "#costs/costs.ts";
import { modelName } from "#runs/models.ts";

const stepNames: Record<Step, string> = {
  answer: "Answers",
  extraction: "Reading claims",
  grouping: "Grouping claims",
  picking: "Picking pages",
  check: "Checking pages",
};

const dollars = (usd: number) => `$${usd.toFixed(4)}`;

export function CostTable({ costs }: { costs: RunCost[] }) {
  const total = costs.reduce((sum, { usd }) => sum + usd, 0);

  return (
    <table aria-label="Cost">
      <thead>
        <tr>
          {["Step", "Model", "Calls", "Cost"].map((title) => (
            <th key={title} scope="col" className="py-2 pr-8 text-left">
              {title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {costs.map(({ step, model, calls, usd }) => (
          <tr key={`${step} ${model}`} className="border-t border-neutral-300">
            <th scope="row" className="py-2 pr-8 text-left font-normal">
              {stepNames[step]}
            </th>
            <td className="py-2 pr-8">{modelName(model)}</td>
            <td className="py-2 pr-8">{calls}</td>
            <td className="py-2 pr-8">{dollars(usd)}</td>
          </tr>
        ))}
        <tr className="border-t border-neutral-300">
          <th scope="row" colSpan={3} className="py-2 pr-8 text-left">
            Total
          </th>
          <td className="py-2 pr-8 font-bold">{dollars(total)}</td>
        </tr>
      </tbody>
    </table>
  );
}
