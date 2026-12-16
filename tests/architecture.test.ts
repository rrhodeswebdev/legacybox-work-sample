import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

const tsFilesIn = (dir: string): readonly string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter(f => f.endsWith('.ts'))
    .map(f => join(dir, f))

const importsOf = (file: string): readonly string[] =>
  [...readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map(m => m[1]!)

const violations = (dir: string, allowed: (specifier: string) => boolean): readonly string[] =>
  tsFilesIn(dir).flatMap(file => importsOf(file).filter(s => !allowed(s)).map(s => `${file} imports ${s}`))

test('domain imports only from domain', () => {
  expect(violations('src/domain', s => s.startsWith('./'))).toEqual([])
})

test('application imports only from domain and application', () => {
  expect(violations('src/application', s => s.startsWith('./') || s.startsWith('../domain/'))).toEqual([])
})

test('no classes in src', () => {
  const withClasses = tsFilesIn('src').filter(f =>
    /^\s*(export\s+)?(default\s+)?(abstract\s+)?class\s/m.test(readFileSync(f, 'utf8')),
  )
  expect(withClasses).toEqual([])
})

test('domain never reads the wall clock', () => {
  const clockReaders = tsFilesIn('src/domain').filter(f => /Date\.now\(|new Date\(/.test(readFileSync(f, 'utf8')))
  expect(clockReaders).toEqual([])
})
