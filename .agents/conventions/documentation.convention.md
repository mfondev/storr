# Documentation convention

## TSDoc
- **Every function and method gets a TSDoc block** (`/** … */`) — exported or not, in both packages. This applies **moving forward**: new functions/methods, and ones you meaningfully change. Don't mass-document untouched existing code; leave it until you touch it.
- Use **TSDoc**, not JSDoc type annotations. TypeScript already carries the types — never repeat them in `@param {type}` form. Describe **intent, behavior, and edge cases**, not the signature.
- Lead with a one-line summary. Add tags only when they say something the names don't:
  - `@param name` — a param whose meaning isn't obvious from its name/type.
  - `@returns` — when the return needs explaining beyond its type.
  - `@throws` — each error condition a caller must handle.
  - `@remarks`, `@example` — context or usage worth showing.
- React components are functions: document the component's purpose. Lean on the props type for prop shapes; call out only non-obvious props in `@remarks`.
- Keep it current — update the TSDoc when you change what the function does. A stale doc is worse than none.
- Trivial one-liners (a bare arrow passed inline, a local closure) don't need a block; name them well instead. The rule is for named, declared functions and methods.
