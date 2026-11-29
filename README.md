# `@exercism/codemirror-lang-julia`

This package gives the [CodeMirror 6](https://codemirror.net) editor support for [Julia](https://julialang.org): highlighting, indentation, folding and autocompletion.
Exercism uses it in the editor on exercism.org.

It is Exercism's fork of [`@plutojl/lang-julia`](https://github.com/JuliaPluto/lang-julia), by the Pluto team.
The `main` branch tracks upstream. Exercism's changes are on the `exercism` branch.
The grammar comes from `@exercism/lezer-julia`, Exercism's fork of [`@plutojl/lezer-julia`](https://github.com/JuliaPluto/lezer-julia).

## Usage

To use it, install it from npm:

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

## Completion

Completion offers these names:

- Julia's keywords, and snippets for `function`, `struct`, `mutable struct`, `abstract type`, `module`, `macro`, `if`, `if`/`else`, `if`/`elseif`/`else`, `for`, `while`, `let`, `do`, `begin`, `try`/`catch` and comprehensions.
- The names exported by `Core` and `Base`, with the first signature from each docstring.
- The names exported by `Dates`, `Printf`, `Random`, `Statistics`, `LinearAlgebra`, `Unicode` and `Test`, once the file has a `using` or `import` line for that library.
- The names in a module after `Base.` or `Dates.`.
- Names defined in the file and in scope at the cursor: functions, macros, structs and other types, modules, constants, variables, parameters, keyword arguments, type parameters, struct fields, and the variables of loops, comprehensions, `let`, `do` blocks, arrow functions and `catch`.

Completion is off inside strings and comments, except in `$(...)` interpolations.

`src/base-names.ts` lists the names in `Core` and `Base`, and a script generates it by running Julia.
To regenerate it, run `npm run base-names` (this needs Docker).
The file holds each name, its kind and one signature line.

## Development

To install the dependencies and build the package, run `npm install`.
To build it again after a change, run `npm run prepare`.
To run the tests, run `bun test`. The tests need [Bun](https://bun.sh).
