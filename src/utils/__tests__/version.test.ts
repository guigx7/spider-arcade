import { afterEach, expect, it } from 'vitest'
import { appVersion, formatVersion } from '../version'

afterEach(() => { document.head.innerHTML = '' })

it('a versão traz o número de commits com três dígitos', () => {
  expect(formatVersion(7)).toBe('1.007')
  expect(formatVersion(21)).toBe('1.021')
  expect(formatVersion(1204)).toBe('1.1204')
})

it('a versão vem do index.html, e some se não houver', () => {
  expect(appVersion()).toBeNull()
  document.head.innerHTML = '<meta name="app-version" content="1.021">'
  expect(appVersion()).toBe('1.021')
})
