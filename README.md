# `@exercism/codemirror-lang-julia`

This package gives the [CodeMirror 6](https://codemirror.net) editor support for [Julia](https://julialang.org): highlighting, indentation, folding and autocompletion.
Exercism uses it in the editor on exercism.org.

It is Exercism's fork of [`@plutojl/lang-julia`](https://github.com/JuliaPluto/lang-julia), by the Pluto team.
The `main` branch follows upstream, and our changes are on the `exercism` branch.
The grammar comes from Exercism's fork of [`@plutojl/lezer-julia`](https://github.com/JuliaPluto/lezer-julia), `@exercism/lezer-julia`.

## Usage

```js
import { julia } from "@exercism/codemirror-lang-julia";

let state = EditorState.create({
  extensions: [julia()],
});
```

`julia()` turns on completion by default.
Pass `julia({ enableCompletion: false })` to turn it off, or `julia({ enableCompletion: false, enableKeywordCompletion: true })` to complete keywords only, as upstream does.

## Completion

Completion offers:

- Julia's keywords, and snippets for `function`, `struct`, `mutable struct`, `abstract type`, `module`, `macro`, `if`, `if`/`else`, `if`/`elseif`/`else`, `for`, `while`, `let`, `do`, `begin`, `try`/`catch` and comprehensions.
- The names exported by `Core` and `Base`, with the first signature from each docstring.
- The names exported by `Dates`, `Printf`, `Random`, `Statistics`, `LinearAlgebra`, `Unicode` and `Test`, once the file has `using` or `import` for that library.
- The names in a module after `Base.` or `Dates.`.
- The names defined in the file that are in scope at the cursor. These are functions, macros, structs and other types, modules, constants, variables, parameters, keyword arguments, type parameters, struct fields, and the variables of loops, comprehensions, `let`, `do` blocks, arrow functions and `catch`.

Nothing is offered inside strings or comments, apart from inside `$(...)` interpolations.

`src/base-names.ts` is generated from Julia itself.
To regenerate it, run `npm run base-names`, which needs Docker.
It keeps only each name, its kind and one signature line.

## Development

```
npm install
npm run prepare
bun test
```

The tests use [Bun](https://bun.sh).
