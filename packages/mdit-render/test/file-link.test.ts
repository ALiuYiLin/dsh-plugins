import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isExplicitFilePath, parseFileLink } from '../src/file-link.ts'

test('recognizes explicit filesystem destinations', () => {
  assert.equal(isExplicitFilePath('./a.ts'), true)
  assert.equal(isExplicitFilePath('../a.ts'), true)
  assert.equal(isExplicitFilePath('/work/a.ts'), true)
  assert.equal(isExplicitFilePath('C:\\work\\a.ts'), true)
  assert.equal(isExplicitFilePath('a.ts'), false)
  assert.equal(isExplicitFilePath('https://example.com/a.ts'), false)
})

test('parses relative and Windows destinations with line suffixes', () => {
  assert.deepEqual(parseFileLink('./src/a.ts#L12'), { path: './src/a.ts', line: 12 })
  assert.deepEqual(parseFileLink('./src/a.ts#L12-L30'), { path: './src/a.ts', line: 12 })
  assert.deepEqual(parseFileLink('src/a.ts:24'), { path: 'src/a.ts', line: 24 })
  assert.deepEqual(parseFileLink('src/a.ts:24-30'), { path: 'src/a.ts', line: 24 })
  assert.deepEqual(parseFileLink('C:\\work\\a.ts:5'), { path: 'C:\\work\\a.ts', line: 5 })
  assert.deepEqual(parseFileLink('a%20b.ts'), { path: 'a b.ts' })
})

test('rejects URLs, queries, fragments, and malformed destinations', () => {
  assert.equal(parseFileLink('https://example.com/a.ts'), undefined)
  assert.equal(parseFileLink('mailto:a@example.com'), undefined)
  assert.equal(parseFileLink('a.ts?raw=1'), undefined)
  assert.equal(parseFileLink('#section'), undefined)
  assert.equal(parseFileLink('a%ZZ.ts'), undefined)
})

test('invalid or absent line suffixes still open the file', () => {
  assert.deepEqual(parseFileLink('a.ts#not-a-line'), { path: 'a.ts' })
  assert.deepEqual(parseFileLink('a.ts#L0'), { path: 'a.ts' })
  assert.deepEqual(parseFileLink('a.ts#L9-L3'), { path: 'a.ts' })
})
