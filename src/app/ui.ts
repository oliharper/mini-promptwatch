import * as stylex from "@stylexjs/stylex";

// Styles shared by the pages and forms.
export const ui = stylex.create({
  input: {
    flexGrow: 1,
    paddingBlock: 6,
    paddingInline: 10,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#c8c8c8",
    borderRadius: 6,
    font: "inherit",
  },
  button: {
    paddingBlock: 6,
    paddingInline: 14,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#1a1a1a",
    borderRadius: 6,
    backgroundColor: { default: "#1a1a1a", ":hover": "#333" },
    color: "white",
    font: "inherit",
    cursor: "pointer",
    opacity: { default: 1, ":disabled": 0.5 },
  },
  secondaryButton: {
    backgroundColor: { default: "white", ":hover": "#f2f2f2" },
    color: "#1a1a1a",
  },
  error: {
    margin: 0,
    color: "#b42318",
  },
  muted: {
    color: "#666",
  },
});
