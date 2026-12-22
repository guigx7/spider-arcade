/** 21 commits viram "1.021". */
export const formatVersion = (commits: number): string => `1.${String(commits).padStart(3, '0')}`

/** A versão chega pelo index.html, contada a cada build e a cada recarga no desenvolvimento. */
export const appVersion = (): string | null => document.querySelector<HTMLMetaElement>('meta[name="app-version"]')?.content ?? null
