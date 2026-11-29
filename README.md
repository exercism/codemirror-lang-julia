# `@plutojl/lang-julia` [![NPM version](https://img.shields.io/npm/v/@plutojl/lang-julia.svg)](https://www.npmjs.org/package/@plutojl/lang-julia)

## Exercism's fork

This is Exercism's fork of [`@plutojl/lang-julia`](https://github.com/JuliaPluto/lang-julia), by the Pluto team.
Exercism uses it in the Julia editor on [exercism.org](https://exercism.org).
It is published on npm as `@exercism/codemirror-lang-julia`.
Our changes are on the `exercism` branch, and the `main` branch follows upstream.
Below this section, the README is upstream's.

The grammar comes from `@exercism/lezer-julia`, Exercism's fork of [`@plutojl/lezer-julia`](https://github.com/JuliaPluto/lezer-julia).
The fork adds autocompletion, which offers these names:

- Julia's keywords, and snippets for `function`, `struct`, `mutable struct`, `abstract type`, `module`, `macro`, `if`, `if`/`else`, `if`/`elseif`/`else`, `for`, `while`, `let`, `do`, `begin`, `try`/`catch` and comprehensions.
- The names exported by `Core` and `Base`, with the first signature from each docstring.
- The names exported by `Dates`, `Printf`, `Random`, `Statistics`, `LinearAlgebra`, `Unicode` and `Test`, once the file has a `using` or `import` line for that library.
- The names in a module after `Base.` or `Dates.`.
- Names defined in the file and in scope at the cursor: functions, macros, structs and other types, modules, constants, variables, parameters, keyword arguments, type parameters, struct fields, and the variables of loops, comprehensions, `let`, `do` blocks, arrow functions and `catch`.

Completion is off inside strings and comments, except in `$(...)` interpolations.

`src/base-names.ts` lists the names in `Core` and `Base`, and a script generates it by running Julia.
To regenerate it, run `npm run base-names` (this needs Docker).
The file holds each name, its kind and one signature line.

### Install and use

To install it, run:

```
npm install @exercism/codemirror-lang-julia
```

Then add `julia()` to the editor's extensions:

```js
import { julia } from "@exercism/codemirror-lang-julia";

let state = EditorState.create({
  extensions: [julia()],
});
```

`julia()` turns on completion by default.
Pass `julia({ enableCompletion: false })` to turn it off, or `julia({ enableCompletion: false, enableKeywordCompletion: true })` to complete keywords only, as upstream does.

### Building and testing

To install the dependencies and build the package, run `npm install`.
To build it again after a change, run `npm run prepare`.
To run the tests, run `bun test`. The tests need [Bun](https://bun.sh).

### Contributing

Contributions to this fork follow the Exercism [Code of Conduct](https://exercism.org/docs/using/legal/code-of-conduct).
Please read about how to [contribute to Exercism](https://exercism.org/docs/building).

---

This package implements [Julia](https://julialang.org) language support for the [CodeMirror 6](https://codemirror.net) code editor.

This is a wrapper around [`@plutojl/lezer-julia`](https://github.com/JuliaPluto/lezer-julia). Go there for issues, latest developments, releases and more.

## Demo site
See this parser in action on our demo page: https://juliapluto.github.io/lang-julia-demo/

## Usage

```
import { julia } from "@exercism/codemirror-lang-julia";

let state = EditorState.create({
  ...
  extensions: [
    julia(),
    ...
  ]
});
```
