// The shape of search suggestions, shared by the suggestion routes and the search bar (components/smart-search).

export type SuggestKind = "date" | "job" | "person" | "leave" | "holiday" | "notes" | "store" | "category" | "claim"
export type Suggestion = { kind: SuggestKind; label: string; detail: string; q: string }
export type SuggestGroup = { title: string; items: Suggestion[] }

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`
