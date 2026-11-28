// Oxlint plugin with our two Tailwind conventions.

// A class that ends in a fractional step: px-2.5, hover:-mt-0.5, gap-1.25.
const FRACTIONAL_STEP = /[a-z]-\d+\.\d+(?=\s|$)/;

// Classes live in the file that renders them. A className may use strings and anything
// declared in the same file (like a variants map), but nothing imported from another module.
const localClasses = {
  create(context) {
    const imported = new Set();
    return {
      ImportDeclaration(node) {
        for (const specifier of node.specifiers) imported.add(specifier.local.name);
      },
      "JSXAttribute[name.name='className'] Identifier"(node) {
        const isPropertyName =
          node.parent.type === "MemberExpression" &&
          node.parent.property === node &&
          !node.parent.computed;
        if (!imported.has(node.name) || isPropertyName) return;
        context.report({
          node,
          message:
            `className uses "${node.name}", which is imported from another file. ` +
            "Classes live in the file that renders them. To share a look, share a component " +
            "(like Button in src/app/components.tsx), not a class string.",
        });
      },
    };
  },
};

// Checks every string in the file, so class strings in a variants map are covered too.
const wholeSteps = {
  create(context) {
    function check(node, text) {
      if (!FRACTIONAL_STEP.test(text)) return;
      context.report({
        node,
        message:
          "Use whole steps of the Tailwind scale (px-3, gap-2), not fractional ones like px-2.5. " +
          "The whole steps are designed to fit together. If a fractional step is really needed, " +
          "disable this rule on that line with a comment that says why.",
      });
    }
    return {
      Literal(node) {
        if (typeof node.value === "string") check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value.cooked);
      },
    };
  },
};

export default {
  meta: { name: "tailwind" },
  rules: { "local-classes": localClasses, "whole-steps": wholeSteps },
};
