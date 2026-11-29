import { EditorState } from "@codemirror/state";
import { ensureSyntaxTree, foldable, syntaxTree } from "@codemirror/language";
import { CompletionContext, CompletionSource } from "@codemirror/autocomplete";
import { describe, expect, test } from "bun:test";
import { julia } from "../src/index";

// `|` marks the cursor.
function stateFor(doc: string) {
  let cur = doc.indexOf("|");
  doc = doc.slice(0, cur) + doc.slice(cur + 1);
  let created = EditorState.create({ doc, selection: { anchor: cur }, extensions: [julia()] });
  // EditorState.create parses for a short time only. Finish the parse, and
  // apply an empty transaction so that syntaxTree(state) has the full tree.
  ensureSyntaxTree(created, doc.length, 5000);
  return { state: created.update({}).state, cur };
}

function get(doc: string, explicit = false) {
  let { state, cur } = stateFor(doc);
  let sources = state.languageDataAt<CompletionSource>("autocomplete", cur);
  let context = new CompletionContext(state, cur, explicit);
  let options: { label: string; type?: string; detail?: string }[] = [];
  for (let source of sources) {
    let result = source(context);
    if (result && !(result instanceof Promise)) options.push(...result.options);
  }
  return options;
}

const labels = (doc: string, explicit = false) => get(doc, explicit).map((o) => o.label);
const has = (doc: string, label: string, explicit = false) => labels(doc, explicit).includes(label);

describe("keywords and snippets", () => {
  test("Hello World's words", () => {
    expect(has("fun|", "function")).toBe(true);
    expect(has('function hello()\n    "Hello, World!"\ne|', "end")).toBe(true);
  });

  test("snippets for the common blocks", () => {
    let snippets = get("|", true).filter((o) => o.type == "keyword" && o.detail);
    let names = snippets.map((o) => `${o.label} ${o.detail}`);
    for (let name of [
      "function definition",
      "struct definition",
      "mutable struct definition",
      "module definition",
      "if block",
      "if / else block",
      "if / elseif / else block",
      "for loop",
      "while loop",
      "let block",
      "do block",
    ])
      expect(names).toContain(name);
  });

  test("keywords", () => {
    expect(has("ret|", "return")).toBe(true);
    expect(has("x = noth|", "nothing")).toBe(true);
  });
});

describe("built-in names", () => {
  test("Base functions and types with their signatures", () => {
    let println = get("print|").find((o) => o.label == "println");
    expect(println?.type).toBe("function");
    expect(println?.detail).toBe("([io::IO], xs...)");
    expect(has("x::Str|", "String")).toBe(true);
    expect(has("Di|", "Dict")).toBe(true);
    expect(has("@sh|", "@show")).toBe(true);
  });

  test("standard library names after `using`", () => {
    expect(has("using Dates\nno|", "now")).toBe(true);
    expect(has("using Dates: Day\nno|", "now")).toBe(true);
    expect(has("no|", "now")).toBe(false);
  });

  test("module members after a dot", () => {
    expect(has("Dates.no|", "now")).toBe(true);
    expect(has("Base.pu|", "push!")).toBe(true);
    expect(has("Dates.no|", "function")).toBe(false);
    expect(has("x.pu|", "push!")).toBe(false);
  });
});

describe("names defined in the file", () => {
  const doc = `
struct Point{T}
    x::T
    y::T
end

const ORIGIN = Point(0, 0)
abstract type Shape end

function distance(a::Point, b::Point; squared = false)
    dx = a.x - b.x
    for (i, v) in enumerate([dx])
        total = v
        |
    end
end

area(r) = pi * r^2
macro twice(ex) end
`;

  test("functions, types, constants and macros at the top level", () => {
    let l = labels(doc, true);
    for (let name of ["Point", "ORIGIN", "Shape", "distance", "area", "@twice"]) expect(l).toContain(name);
  });

  test("parameters, locals and loop variables in scope", () => {
    let l = labels(doc, true);
    for (let name of ["a", "b", "squared", "dx", "i", "v", "total"]) expect(l).toContain(name);
  });

  test("names out of scope are left out", () => {
    let l = labels(doc.replace("|", "") + "\n|", true);
    for (let name of ["a", "dx", "i", "r", "ex", "x", "T"]) expect(l).not.toContain(name);
    expect(l).toContain("distance");
  });

  test("short function parameters, struct fields and type parameters", () => {
    expect(has("area(radius) = rad|", "radius")).toBe(true);
    expect(has("struct P{T}\n  value::T\n  |\nend", "value", true)).toBe(true);
    expect(has("struct P{T}\n  value::|\nend", "T", true)).toBe(true);
    expect(has("f(x::T) where T = |", "T", true)).toBe(true);
  });

  test("do blocks, let, arrow functions, comprehensions and catch", () => {
    expect(has("map(xs) do item\n  it|\nend", "item")).toBe(true);
    expect(has("let count = 1\n  cou|\nend", "count")).toBe(true);
    expect(has("f = word -> wor|", "word")).toBe(true);
    expect(has("[letter * 2 for letter in xs if lett|]", "letter")).toBe(true);
    expect(has("try\n  f()\ncatch err\n  er|\nend", "err")).toBe(true);
    expect(has("[x for x in xs]\nx|", "x")).toBe(false);
  });

  test("names imported with `using X: name`", () => {
    expect(has("using .AtbashCipher: encode\nenc|", "encode")).toBe(true);
  });

  test("the name being typed is left out", () => {
    expect(has("function hel|", "hel")).toBe(false);
  });
});

describe("where completion is offered", () => {
  test("nothing inside strings and comments", () => {
    expect(get('"fun|"').length).toBe(0);
    expect(get("# fun|").length).toBe(0);
    expect(get("#= fun| =#").length).toBe(0);
  });

  test("inside string interpolations", () => {
    expect(has('name = 1\n"Hello, $(na|)"', "name")).toBe(true);
  });
});

describe("folding", () => {
  test("blocks fold to their end", () => {
    let { state } = stateFor("function f(x)\n    x + 1\nend|");
    let range = foldable(state, 0, state.doc.line(1).to);
    expect(range).toEqual({ from: 13, to: 24 });
  });
});

describe("parsing", () => {
  test("a ternary with a comparison in its middle branch", () => {
    let { state } = stateFor("leap(y) = y % 100 == 0 ? y % 400 == 0 : y % 4 == 0|");
    let errors = 0;
    syntaxTree(state).iterate({ enter: (n) => { if (n.type.isError) errors++ } });
    expect(errors).toBe(0);
  });
});
