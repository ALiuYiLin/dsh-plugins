import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AssistantBlock } from '../src/contracts.ts'
import { selectBlocks, summarizeReasoning } from '../src/view/blocks.ts'

const blocks: readonly AssistantBlock[] = [
  { kind: 'reasoning', text: 'plan the answer' },
  { kind: 'text', text: '# Answer' },
  { kind: 'tool-call', callId: 'call:1', name: 'read', argsRaw: '{"path":"a"}' },
  { kind: 'image', attachment: { id: 'image:1' } },
]

test('an unsplit row renders reasoning and response blocks', () => {
  const selected = selectBlocks(blocks, undefined)
  assert.deepEqual(selected.reasoning.map(block => block.text), ['plan the answer'])
  assert.deepEqual(selected.response.map(block => block.kind), ['text', 'image'])
})

test('a reasoning occurrence keeps only the think blocks', () => {
  const selected = selectBlocks(blocks, 'reasoning')
  assert.equal(selected.response.length, 0)
  assert.deepEqual(selected.reasoning.map(block => block.text), ['plan the answer'])
})

test('a response occurrence drops reasoning and tool heads', () => {
  const selected = selectBlocks(blocks, 'response')
  assert.equal(selected.reasoning.length, 0)
  assert.deepEqual(selected.response.map(block => block.kind), ['text', 'image'])
})

test('a reasoning summary uses the first non-empty line without markers', () => {
  assert.equal(summarizeReasoning('\n# **Plan** the work\nmore'), 'Plan the work')
})

test('a reasoning summary is cut to one bounded line', () => {
  const summary = summarizeReasoning(`**${'x'.repeat(300)}**`)
  assert.equal(summary.length, 101)
  assert.ok(summary.endsWith('…'))
})

test('a reasoning block without text has no summary', () => {
  assert.equal(summarizeReasoning('\n \n'), '')
})
