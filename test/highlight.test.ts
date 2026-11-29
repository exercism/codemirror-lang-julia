import { highlightTree, Highlighter } from "@lezer/highlight";
import { describe, expect, test } from "bun:test";
import { juliaLanguage } from "../src/index";

// Names every tag, so each piece of text maps to the tags that style it.
const names: Highlighter = { style: (tags) => tags.map(String).join(" ") };

function tagsOf(doc: string) {
  let out: Record<string, string> = {};
  highlightTree(juliaLanguage.parser.parse(doc), names, (from, to, cls) => {
    out[doc.slice(from, to)] = cls;
  });
  return out;
}

describe("highlighting", () => {
  test("definitions, calls, types and literals", () => {
    let c = tagsOf('struct Point\n  x::Int\nend\n# note\nfunction norm2(p)\n  sqrt(p.x^2) + Base.abs(1)\nend\nsay(s) = println("hi")');
    expect(c["Point"]).toBe("definition(typeName)");
    expect(c["Int"]).toContain("typeName");
    expect(c["norm2"]).toBe("function(definition(variableName))");
    expect(c["say"]).toBe("function(variableName)");
    expect(c["sqrt"]).toBe("function(variableName)");
    expect(c["abs"]).toBe("function(variableName)");
    expect(c["println"]).toBe("function(variableName)");
    expect(c["function"]).toBe("definitionKeyword");
    expect(c['"hi"']).toBe("string");
    expect(c["2"]).toBe("integer");
    expect(c["# note"]).toBe("lineComment");
    expect(c["^"]).toBe("arithmeticOperator");
  });
});
