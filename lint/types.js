const IF_UNAVOIDABLE =
  "If it really cannot be avoided, disable this rule on that line with a comment that says why.";

const noCast = {
  create(context) {
    const reportCast = (node) =>
      context.report({
        node,
        message:
          "A cast makes TypeScript trust a type instead of checking it. " +
          "For data from outside the code (a JSON file, a library's `object`, a job's output), " +
          "parse it with a Zod schema and take the type from the schema with `z.infer`. " +
          "For a type another module returns, import the type that module exports. " +
          "When a runtime check proves the type, write the check as a type guard " +
          "(`(node: Node): node is Element => ...`). To check a value against a type without " +
          `changing it, use \`satisfies\`. ${IF_UNAVOIDABLE}`,
      });
    return {
      TSAsExpression(node) {
        if (node.parent.type === "TSAsExpression") return;
        const isConstAssertion =
          node.typeAnnotation.type === "TSTypeReference" &&
          node.typeAnnotation.typeName.name === "const";
        if (!isConstAssertion) reportCast(node);
      },
      TSTypeAssertion: reportCast,
      TSNonNullExpression(node) {
        context.report({
          node,
          message:
            "`!` makes TypeScript trust that a value is there instead of checking it. " +
            "Check it (`if (!row) return`), or give the value a type that says it is always " +
            `there where it comes from. ${IF_UNAVOIDABLE}`,
        });
      },
    };
  },
};

const noAny = {
  create(context) {
    return {
      TSAnyKeyword(node) {
        context.report({
          node,
          message:
            "`any` turns type checking off for everything it touches. Use the real type, " +
            `or \`unknown\` and parse the value with a Zod schema. ${IF_UNAVOIDABLE}`,
        });
      },
    };
  },
};

const DERIVING = new Set(["ReturnType", "Parameters"]);

const isOwnCode = (source) => source.startsWith("#") || source.startsWith(".");

function leftmostName(entityName) {
  return entityName.type === "TSQualifiedName" ? leftmostName(entityName.left) : entityName.name;
}

const ownerExportsType = {
  create(context) {
    const importedFromOwnCode = new Set();
    return {
      ImportDeclaration(node) {
        if (!isOwnCode(node.source.value)) return;
        for (const specifier of node.specifiers) importedFromOwnCode.add(specifier.local.name);
      },
      TSTypeReference(node) {
        const helper = node.typeName.name;
        const [query] = node.typeArguments?.params ?? [];
        if (!DERIVING.has(helper) || query?.type !== "TSTypeQuery") return;
        const name = leftmostName(query.exprName);
        if (!importedFromOwnCode.has(name)) return;
        context.report({
          node,
          message:
            `\`${helper}<typeof ${name}>\` digs a type out of another module's function. ` +
            "Export a named type next to the function in the module that owns it " +
            "(`export type Source = Awaited<ReturnType<typeof getSources>>[number];` in " +
            "sources.ts) and import that name.",
        });
      },
    };
  },
};

export default {
  meta: { name: "types" },
  rules: { "no-cast": noCast, "no-any": noAny, "owner-exports-type": ownerExportsType },
};
