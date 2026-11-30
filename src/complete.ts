import { NodeWeakMap, SyntaxNode } from "@lezer/common";
import { syntaxTree } from "@codemirror/language";
import type { Text } from "@codemirror/state";
import {
  Completion,
  CompletionContext,
  CompletionSource,
  snippetCompletion as snip,
} from "@codemirror/autocomplete";
import { baseNames, stdlibNames, NameEntry } from "./base-names";
import { completeWords } from "./complete-words";

// KEYWORDS

const keywordList = [
  "baremodule", "begin", "break", "catch", "const", "continue",
  "do", "else", "elseif", "end", "export", "false", "finally", "for", "function",
  "global", "if", "import", "in", "isa", "let", "local", "macro", "module",
  "nothing", "primitive type", "public", "quote", "return",
  "struct", "true", "try", "using", "where", "while",
];

export const keywords: readonly Completion[] = keywordList.map((label) => ({ label, type: "keyword" }));

// SNIPPETS

export const snippets: readonly Completion[] = [
  snip("function ${name}(${params})\n\t${}\nend", {
    label: "function",
    detail: "definition",
    type: "keyword",
  }),
  snip("${name}(${params}) = ${body}", {
    label: "f(x) =",
    detail: "short function definition",
    type: "keyword",
  }),
  snip("struct ${Name}\n\t${field}\nend", {
    label: "struct",
    detail: "definition",
    type: "keyword",
  }),
  snip("mutable struct ${Name}\n\t${field}\nend", {
    label: "mutable struct",
    detail: "definition",
    type: "keyword",
  }),
  snip("abstract type ${Name} end", {
    label: "abstract type",
    detail: "definition",
    type: "keyword",
  }),
  snip("module ${Name}\n\n${}\n\nend", {
    label: "module",
    detail: "definition",
    type: "keyword",
  }),
  snip("macro ${name}(${params})\n\t${}\nend", {
    label: "macro",
    detail: "definition",
    type: "keyword",
  }),
  snip("if ${condition}\n\t${}\nend", {
    label: "if",
    detail: "block",
    type: "keyword",
  }),
  snip("if ${condition}\n\t${}\nelse\n\t${}\nend", {
    label: "if",
    detail: "/ else block",
    type: "keyword",
  }),
  snip("if ${condition}\n\t${}\nelseif ${condition}\n\t${}\nelse\n\t${}\nend", {
    label: "if",
    detail: "/ elseif / else block",
    type: "keyword",
  }),
  snip("for ${item} in ${collection}\n\t${}\nend", {
    label: "for",
    detail: "loop",
    type: "keyword",
  }),
  snip("for (${i}, ${item}) in enumerate(${collection})\n\t${}\nend", {
    label: "for",
    detail: "enumerate loop",
    type: "keyword",
  }),
  snip("while ${condition}\n\t${}\nend", {
    label: "while",
    detail: "loop",
    type: "keyword",
  }),
  snip("let ${name} = ${value}\n\t${}\nend", {
    label: "let",
    detail: "block",
    type: "keyword",
  }),
  snip("do ${x}\n\t${}\nend", {
    label: "do",
    detail: "block",
    type: "keyword",
  }),
  snip("begin\n\t${}\nend", {
    label: "begin",
    detail: "block",
    type: "keyword",
  }),
  snip("try\n\t${}\ncatch ${e}\n\t${}\nend", {
    label: "try",
    detail: "/ catch block",
    type: "keyword",
  }),
  snip("[${x} for ${x} in ${collection}]", {
    label: "[for]",
    detail: "comprehension",
    type: "keyword",
  }),
];

// BUILT-IN NAMES

const kindToType: Record<string, string> = {
  function: "function",
  macro: "function",
  type: "type",
  namespace: "namespace",
  constant: "constant",
};

function toCompletions(entries: NameEntry[]): Completion[] {
  return entries.map(([label, kind, signature]) => {
    let option: Completion = { label, type: kindToType[kind] || "variable" };
    if (signature) option.detail = signature.slice(label.length);
    return option;
  });
}

export const builtins: readonly Completion[] = toCompletions(baseNames);

const stdlibCompletions: Record<string, Completion[]> = {};
function stdlib(name: string): Completion[] | undefined {
  if (!(name in stdlibNames)) return undefined;
  return (stdlibCompletions[name] ||= toCompletions(stdlibNames[name]));
}

// NAMES DEFINED IN THE FILE

// Nodes that start a new scope. Names defined inside one are offered only
// inside it. `if` and `begin` blocks share their parent's scope, as in Julia.
const scopeNodes = new Set([
  "Program", "ModuleDefinition", "FunctionDefinition", "MacroDefinition",
  "StructDefinition", "LetStatement", "ForStatement", "WhileStatement",
  "TryStatement", "DoClause", "ArrowFunctionExpression", "Generator",
  "ShortFunction",
]);

type Def = (node: SyntaxNode, type: string) => void;

function children(node: SyntaxNode): SyntaxNode[] {
  let out: SyntaxNode[] = [];
  for (let ch = node.firstChild; ch; ch = ch.nextSibling) out.push(ch);
  return out;
}

// The names bound by the target of an assignment or a for loop:
// `x`, `x::Int`, `(a, b)`, `a, b`, `a.b` (nothing) and so on.
function targetNames(node: SyntaxNode, def: Def, type = "variable") {
  switch (node.name) {
    case "Identifier":
      def(node, type);
      break;
    case "TupleExpression":
    case "OpenTuple":
    case "ParenExpression":
      for (let ch of children(node)) targetNames(ch, def, type);
      break;
    case "BinaryExpression": // `x::Int`
    case "SplatExpression": // `xs...`
    case "KwArg": // `x = 1` as a parameter
    case "Assignment":
      if (node.firstChild) targetNames(node.firstChild, def, type);
      break;
  }
}

// The parameters of a function signature such as `f(a, b::Int; c = 1)`,
// `f(x)::Int` or `f(x::T) where T`.
function callOf(node: SyntaxNode | null): SyntaxNode | null {
  while (node && node.name == "BinaryExpression") node = node.firstChild;
  return node && node.name == "CallExpression" ? node : null;
}

function signatureParams(signature: SyntaxNode, def: Def) {
  // `where T` and `where {T <: Real}` declare type parameters.
  for (let node: SyntaxNode | null = signature; node && node.name == "BinaryExpression"; node = node.firstChild) {
    let where = node.getChild("where");
    let type = node.getChild("Type");
    if (where && type) typeParams(type, def);
  }
  let call = callOf(signature);
  let args = call ? call.getChild("Arguments") : signature.name == "TupleExpression" ? signature : null;
  if (!args) return;
  for (let arg of children(args)) {
    if (arg.name == "KeywordArguments") for (let kw of children(arg)) targetNames(kw, def);
    else targetNames(arg, def);
  }
}

function typeParams(node: SyntaxNode, def: Def) {
  let inner = node.name == "Type" ? node.firstChild : node;
  if (!inner) return;
  if (inner.name == "BraceExpression") for (let ch of children(inner)) typeParams(ch, def);
  else if (inner.name == "BinaryExpression" || inner.name == "UnaryExpression") {
    if (inner.firstChild) typeParams(inner.firstChild, def);
  } else if (inner.name == "Identifier") def(inner, "type");
}

// The name defined by a signature: `f` in `f(x)`, `Base.show(io, x)` (none).
function signatureName(signature: SyntaxNode): SyntaxNode | null {
  if (signature.name == "Identifier") return signature;
  let call = callOf(signature);
  let head = call && call.firstChild;
  return head && head.name == "Identifier" ? head : null;
}

function typeHeadName(head: SyntaxNode): SyntaxNode | null {
  let node: SyntaxNode | null = head.firstChild;
  if (node && node.name == "TypeHeadSubtype") node = node.firstChild && node.firstChild.firstChild;
  if (node && node.name == "ParametrizedExpression") node = node.firstChild;
  return node && node.name == "Identifier" ? node : null;
}

// A short function definition is an assignment with a call on its left.
function isShortFunction(node: SyntaxNode) {
  return node.name == "Assignment" && !!node.firstChild && !!callOf(node.firstChild);
}

// Names that a node defines in the scope that contains it.
function outerDefs(node: SyntaxNode, def: Def): boolean {
  switch (node.name) {
    case "FunctionDefinition": {
      let sig = node.getChild("Signature");
      let name = sig && sig.firstChild && signatureName(sig.firstChild);
      if (name) def(name, "function");
      return true;
    }
    case "MacroDefinition": {
      let sig = node.getChild("Signature");
      let name = sig && sig.firstChild && signatureName(sig.firstChild);
      if (name) def(name, "macro");
      return true;
    }
    case "StructDefinition":
    case "AbstractDefinition":
    case "PrimitiveDefinition": {
      let head = node.getChild("TypeHead");
      let name = head && typeHeadName(head);
      if (name) def(name, "type");
      return true;
    }
    case "ModuleDefinition": {
      let name = node.getChild("Identifier");
      if (name) def(name, "namespace");
      return true;
    }
    case "Assignment": {
      let lhs = node.firstChild;
      if (!lhs) return false;
      if (isShortFunction(node)) {
        let name = signatureName(lhs);
        if (name) def(name, "function");
        return true;
      }
      targetNames(lhs, def);
      return false;
    }
    case "LocalStatement":
    case "GlobalStatement":
      for (let ch of children(node)) targetNames(ch, def);
      return false;
    case "ConstStatement": {
      let a = node.lastChild;
      if (a && a.name == "Assignment" && a.firstChild) targetNames(a.firstChild, def, "constant");
      return true;
    }
    case "ImportStatement":
    case "UsingStatement": {
      let selected = node.getChild("SelectedImport");
      if (selected) {
        let paths = selected.getChildren("ImportPath");
        for (let path of paths.slice(1)) {
          let last = path.lastChild;
          if (last && last.name == "Identifier") def(last, "function");
        }
      }
      return true;
    }
  }
  return false;
}

// Names that a scope node defines for its own body.
function innerDefs(node: SyntaxNode, def: Def) {
  switch (node.name) {
    case "FunctionDefinition":
    case "MacroDefinition": {
      let sig = node.getChild("Signature");
      if (sig && sig.firstChild) signatureParams(sig.firstChild, def);
      break;
    }
    case "Assignment": // a short function definition
      if (node.firstChild) signatureParams(node.firstChild, def);
      break;
    case "StructDefinition": {
      let head = node.getChild("TypeHead");
      let name = head && typeHeadName(head);
      let parametrized = name && name.parent;
      if (parametrized && parametrized.name == "ParametrizedExpression") {
        let brace = parametrized.getChild("BraceExpression");
        if (brace) typeParams(brace, def);
      }
      for (let ch of children(node)) {
        if (ch.name == "Identifier") def(ch, "property");
        else if (ch.name == "BinaryExpression" && ch.firstChild && ch.firstChild.name == "Identifier")
          def(ch.firstChild, "property");
      }
      break;
    }
    case "ForStatement":
      for (let b of node.getChildren("ForBinding")) if (b.firstChild) targetNames(b.firstChild, def);
      break;
    case "Generator":
      for (let gen of node.getChildren("GenFor"))
        for (let b of gen.getChildren("ForBinding")) if (b.firstChild) targetNames(b.firstChild, def);
      break;
    case "LetStatement":
      for (let b of node.getChildren("LetBinding")) if (b.firstChild) targetNames(b.firstChild, def);
      break;
    case "DoClause": {
      let params = node.getChild("Parameters");
      if (params) for (let p of children(params)) targetNames(p, def);
      break;
    }
    case "ArrowFunctionExpression":
      if (node.firstChild) targetNames(node.firstChild, def);
      break;
    case "TryStatement": {
      let capture = node.getChild("CatchClause")?.getChild("ExceptionCapture");
      if (capture && capture.firstChild) targetNames(capture.firstChild, def);
      break;
    }
  }
}

function isScope(node: SyntaxNode) {
  return scopeNodes.has(node.name) || isShortFunction(node);
}

const cache = new NodeWeakMap<readonly Completion[]>();

// The names defined directly in a scope, without those of nested scopes.
function getScope(doc: Text, scope: SyntaxNode): readonly Completion[] {
  let cached = cache.get(scope);
  if (cached) return cached;
  let completions: Completion[] = [];
  let seen = new Set<string>();
  let def: Def = (node, type) => {
    let label = doc.sliceString(node.from, node.to);
    if (!label || seen.has(label)) return;
    seen.add(label);
    completions.push({ label: type == "macro" ? "@" + label : label, type: type == "macro" ? "function" : type });
  };
  innerDefs(scope, def);
  let walk = (node: SyntaxNode) => {
    for (let ch of children(node)) if (!outerDefs(ch, def) && !isScope(ch)) walk(ch);
  };
  walk(scope);
  cache.set(scope, completions);
  return completions;
}

const dontComplete = [
  "StringLiteral", "CommandLiteral", "NsStringLiteral", "NsCommandLiteral",
  "LineComment", "BlockComment", "CharLiteral", "Symbol", "Field",
];

const identifier = /@?[\p{L}_][\p{L}\p{N}_!′]*$/u;

// Inside a string, an interpolation such as `"$(name)"` holds code that can
// be completed.
function inDontComplete(node: SyntaxNode): boolean {
  for (let cur: SyntaxNode | null = node; cur; cur = cur.parent) {
    if (cur.name == "ParenExpression" || cur.name == "TupleExpression") {
      let parent = cur.parent;
      if (parent && (parent.name == "StringLiteral" || parent.name == "CommandLiteral")) return false;
    }
    if (dontComplete.indexOf(cur.name) > -1) {
      // `$name` inside a string is an Identifier child of the string.
      if (cur.name == "StringLiteral" && node.name == "Identifier" && node.parent == cur) return false;
      return true;
    }
  }
  return false;
}

/// Completes names defined in the file, in scope at the cursor.
export const localCompletionSource: CompletionSource = (context) => {
  let inner = syntaxTree(context.state).resolveInner(context.pos, -1);
  if (inDontComplete(inner)) return null;
  let word = context.matchBefore(identifier);
  if (!word && !context.explicit) return null;
  let options: Completion[] = [];
  for (let pos: SyntaxNode | null = inner; pos; pos = pos.parent) {
    if (isScope(pos)) options = options.concat(getScope(context.state.doc, pos));
  }
  // Leave out the name being typed, when the file's only use of it is here.
  if (word) options = options.filter((o) => o.label != word!.text);
  return { options, from: word ? word.from : context.pos, validFor: identifier };
};

// The libraries named by `using` or `import` statements in the file, such
// as `Dates` in `using Dates` or `using Dates: now`.
function usedLibraries(context: CompletionContext): string[] {
  let found: string[] = [];
  let scan = (node: SyntaxNode) => {
    for (let ch of children(node)) {
      if (ch.name == "UsingStatement" || ch.name == "ImportStatement") {
        let selected = ch.getChild("SelectedImport");
        let paths = selected ? selected.getChildren("ImportPath").slice(0, 1) : ch.getChildren("ImportPath");
        for (let path of paths) {
          let first = path.getChild("Identifier");
          if (first) found.push(context.state.sliceDoc(first.from, first.to));
        }
      } else if (ch.name == "ModuleDefinition") {
        scan(ch);
      }
    }
  };
  scan(syntaxTree(context.state).topNode);
  return found;
}

/// Completes `Base` names, and the names of standard libraries such as
/// `Dates` once the file has `using Dates`.
export const builtinCompletionSource: CompletionSource = (context) => {
  let inner = syntaxTree(context.state).resolveInner(context.pos, -1);
  if (inDontComplete(inner)) return null;
  let word = context.matchBefore(identifier);
  if (!word && !context.explicit) return null;
  let options: Completion[] = builtins.slice();
  for (let lib of usedLibraries(context)) {
    let names = stdlib(lib);
    if (names) options = options.concat(names);
  }
  return { options, from: word ? word.from : context.pos, validFor: identifier };
};

/// Completes the names in a module after `Base.` or `Dates.`.
export const memberCompletionSource: CompletionSource = (context) => {
  let match = context.matchBefore(/[\p{L}_][\p{L}\p{N}_]*\.@?[\p{L}\p{N}_!]*$/u);
  if (!match) return null;
  let dot = match.text.indexOf(".");
  let module = match.text.slice(0, dot);
  let options = module == "Base" || module == "Core" ? builtins : stdlib(module);
  if (!options) return null;
  return { options: options as Completion[], from: match.from + dot + 1, validFor: /^@?[\p{L}\p{N}_!]*$/u };
};

const keywordSource = completeWords(keywords.concat(snippets));

// Completion after a dot belongs to memberCompletionSource. A range such as
// `1..` or a splat such as `xs...` doesn't count.
function notAfterDot(source: CompletionSource): CompletionSource {
  return (context) => {
    let before = context.state.sliceDoc(Math.max(0, context.pos - 200), context.pos);
    if (/(^|[^.])\.@?[\p{L}\p{N}_!]*$/u.test(before)) return null;
    return source(context);
  };
}

export const juliaCompletionSources: readonly CompletionSource[] = [
  notAfterDot(localCompletionSource),
  notAfterDot(builtinCompletionSource),
  notAfterDot((context) => {
    let inner = syntaxTree(context.state).resolveInner(context.pos, -1);
    return inDontComplete(inner) ? null : keywordSource(context);
  }),
  memberCompletionSource,
];
