// Oxlint plugin with our two Tailwind conventions, checked on every className attribute.

// A class that ends in a fractional step: px-2.5, hover:-mt-0.5, gap-1.25.
const FRACTIONAL_STEP = /[a-z]-\d+\.\d+(?=\s|$)/;

// Classes written where they are used: a string, a template without ${}, or a choice
// between two such values (variant === "primary" ? "..." : "...").
function isWrittenInPlace(node) {
  if (node.type === "Literal") return typeof node.value === "string";
  if (node.type === "TemplateLiteral") return node.expressions.length === 0;
  if (node.type === "ConditionalExpression")
    return isWrittenInPlace(node.consequent) && isWrittenInPlace(node.alternate);
  return false;
}

function classTexts(node) {
  if (node.type === "Literal") return [node.value];
  if (node.type === "TemplateLiteral") return [node.quasis[0].value.cooked];
  return [...classTexts(node.consequent), ...classTexts(node.alternate)];
}

// The value of className="..." or className={...}, or undefined for other attributes.
function classNameValue(attribute) {
  if (attribute.name.name !== "className" || !attribute.value) return undefined;
  const { value } = attribute;
  return value.type === "JSXExpressionContainer" ? value.expression : value;
}

const inlineClasses = {
  create: (context) => ({
    JSXAttribute(node) {
      const value = classNameValue(node);
      if (!value || isWrittenInPlace(value)) return;
      context.report({
        node,
        message:
          "Write Tailwind classes in the className attribute itself, not in a variable, constant or helper. " +
          "To share a look, make a small component (like Button in src/app/components.tsx) that owns its classes.",
      });
    },
  }),
};

const wholeSteps = {
  create: (context) => ({
    JSXAttribute(node) {
      const value = classNameValue(node);
      if (!value || !isWrittenInPlace(value)) return;
      if (!classTexts(value).some((text) => FRACTIONAL_STEP.test(text))) return;
      context.report({
        node,
        message:
          "Use whole steps of the Tailwind scale (px-3, gap-2), not fractional ones like px-2.5. " +
          "The whole steps are designed to fit together. If a fractional step is really needed, " +
          "disable this rule on that line with a comment that says why.",
      });
    },
  }),
};

export default {
  meta: { name: "tailwind" },
  rules: { "inline-classes": inlineClasses, "whole-steps": wholeSteps },
};
