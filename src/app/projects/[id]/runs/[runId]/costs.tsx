import type { RunCost, Step } from "#costs/costs.ts";
import { Cell, ModelChip, Table } from "#app/components.tsx";

const stepNames: Record<Step, string> = {
  answer: "Answers",
  extraction: "Reading claims",
  grouping: "Grouping claims",
  picking: "Picking pages",
  check: "Checking pages",
};

export const dollars = (usd: number, digits = 4) => `$${usd.toFixed(digits)}`;

export function totalCost(costs: RunCost[]) {
  return costs.reduce((sum, { usd }) => sum + usd, 0);
}

export function CostTable({ costs }: { costs: RunCost[] }) {
  return (
    <Table label="Cost" columns={["Step", "Model", "Calls", "Cost"]}>
      {costs.map(({ step, model, calls, usd }) => (
        <tr key={`${step} ${model}`}>
          <th scope="row" className="px-4 py-3 text-left font-normal">
            {stepNames[step]}
          </th>
          <Cell>
            <ModelChip model={model} />
          </Cell>
          <Cell>{calls}</Cell>
          <Cell>{dollars(usd)}</Cell>
        </tr>
      ))}
      <tr>
        <th scope="row" colSpan={3} className="px-4 py-3 text-left font-medium">
          Total
        </th>
        <Cell>
          <span className="font-medium">{dollars(totalCost(costs))}</span>
        </Cell>
      </tr>
    </Table>
  );
}
