import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

const heading: Components["h3"] = (props) => <h3 {...props} className="mt-4 font-medium" />;

const components: Components = {
  p: (props) => <p {...props} className="mt-3 first:mt-0" />,
  ul: (props) => <ul {...props} className="mt-3 list-disc pl-5" />,
  ol: (props) => <ol {...props} className="mt-3 list-decimal pl-5" />,
  h1: heading,
  h2: heading,
  h3: heading,
  table: (props) => (
    <div className="mt-3 overflow-x-auto">
      <table {...props} className="w-full text-left" />
    </div>
  ),
  th: (props) => (
    <th {...props} className="border-b border-neutral-200 py-1 pr-3 font-normal text-neutral-500" />
  ),
  td: (props) => <td {...props} className="border-b border-neutral-100 py-2 pr-3 align-top" />,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="rounded-sm bg-neutral-100 px-1 text-xs text-neutral-600 hover:bg-neutral-200"
    >
      {children}
    </a>
  ),
};

export function AnswerText({ text }: { text: string }) {
  return (
    <div className="max-w-2xl leading-relaxed text-neutral-800">
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </Markdown>
    </div>
  );
}

export function AnswerLine({ text }: { text: string }) {
  return <PlainText text={text.split("\n").find((line) => line.trim() !== "") ?? ""} />;
}

export function PlainText({ text }: { text: string }) {
  return (
    <Markdown allowedElements={[]} unwrapDisallowed>
      {text}
    </Markdown>
  );
}
