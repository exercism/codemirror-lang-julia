import { NodeProp } from "@lezer/common";
import { parser } from "@exercism/lezer-julia";
import {
  continuedIndent,
  indentNodeProp,
  foldNodeProp,
  foldInside,
  LanguageSupport,
  LRLanguage,
} from "@codemirror/language";
import type { SyntaxNode } from "@lezer/common";
import type { EditorState } from "@codemirror/state";

// Folds a block from the end of its first line to its `end` keyword.
function foldBlock(node: SyntaxNode, state: EditorState) {
  let last = node.lastChild;
  if (!last || last.name != "end") return null;
  let from = state.doc.lineAt(node.from).to;
  let to = last.from;
  return to > from ? { from, to } : null;
}
import * as autocomplete from "@codemirror/autocomplete";
import { juliaCompletionSources } from "./complete";

export {
  localCompletionSource,
  builtinCompletionSource,
  memberCompletionSource,
  juliaCompletionSources,
  keywords,
  snippets,
  builtins,
} from "./complete";

export const juliaLanguage = LRLanguage.define({
  name: "julia",
  parser: parser.configure({
    props: [
      indentNodeProp.add({
        IfStatement: continuedIndent({ except: /^\s*(end\b|else\b|elseif\b)/ }),
        TryStatement: continuedIndent({ except: /^\s*(end\b|else\b|finally\b)/ }),
        "Definition CompoundStatement": continuedIndent({ except: /^\s*(end\b)/ }), // node groups

        ExportStatement: continuedIndent(),
        ImportStatement: continuedIndent(),
        ReturnStatement: continuedIndent(),

        Assignment: continuedIndent(),
        BinaryExpression: continuedIndent(),
        TernaryExpression: continuedIndent(),
      }),
      foldNodeProp.add({
        "FunctionDefinition MacroDefinition StructDefinition ModuleDefinition": foldBlock,
        "IfStatement ForStatement WhileStatement LetStatement TryStatement": foldBlock,
        "BeginStatement QuoteStatement DoClause": foldBlock,
        "VectorExpression MatrixExpression ComprehensionExpression Arguments TupleExpression": foldInside,
      }),
    ],
  }),
  languageData: {
    closeBrackets: { brackets: ["(", "[", "{", "'", '"', "`", "'''", '"""', "```"] },
    commentTokens: { line: "#", block: { open: "#=", close: "=#" } },
    indentOnInput: /^\s*(\]|\}|\)|end|else|elseif|catch|finally)$/,
    wordChars: "⁺⁻⁼⁽⁾₉₊₋₌₍₎℘⅀⅁⅂⅃⅄𝛁𝛛𝛻𝜕𝜵𝝏𝝯𝞉𝞩𝟃!",
  },
});

function collectKeywords() {
  let keywords = [];
  for (let node of parser.nodeSet.types) {
    let groups = node.prop(NodeProp.group);
    let group = groups != null ? groups[0] : null;
    if (group === "keyword") {
      keywords.push({ label: node.name, type: "keyword" });
    }
  }
  return keywords;
}

export const keywordCompletion = juliaLanguage.data.of({
  autocomplete: autocomplete.completeFromList(collectKeywords()),
});

/// Completes keywords, snippets, the names in `Base` and the standard
/// libraries used in the file, and the names defined in the file that are in
/// scope at the cursor.
export const juliaCompletion = juliaCompletionSources.map((source) => juliaLanguage.data.of({ autocomplete: source }));

export type JuliaLanguageConfig = {
  /** Enable keyword completion only */
  enableKeywordCompletion?: boolean;
  /** Enable full completion: keywords, snippets, built-ins and names in the file */
  enableCompletion?: boolean;
};

const defaultConfig: JuliaLanguageConfig = {
  enableKeywordCompletion: false,
  enableCompletion: true,
};

export function julia(config: JuliaLanguageConfig = defaultConfig) {
  config = { ...defaultConfig, ...config };
  let extensions = [];
  if (config.enableCompletion) {
    extensions.push(juliaCompletion);
  } else if (config.enableKeywordCompletion) {
    extensions.push(keywordCompletion);
  }
  return new LanguageSupport(juliaLanguage, extensions);
}
