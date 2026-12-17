import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerChatMarkdownSkill } from '../src/skill.ts'
import type { ChatMarkdownSkill, SkillHostContext } from '../src/skill.ts'

/** A skill registry double that records registrations and their disposal. */
function skillsDouble(): {
  captured: ChatMarkdownSkill[]
  unregistered: () => boolean
  dispose: () => void
  ctx: SkillHostContext
} {
  const captured: ChatMarkdownSkill[] = []
  let disposed = false
  let disposer: (() => void) | undefined
  return {
    captured,
    unregistered: () => disposed,
    dispose: () => { disposer?.() },
    ctx: {
      get(name) {
        if (name !== 'skills') return undefined
        return {
          register(skill: ChatMarkdownSkill) {
            captured.push(skill)
            return () => { disposed = true }
          },
        }
      },
      effect(callback) {
        disposer = callback() ?? undefined
        return () => { disposer?.() }
      },
    },
  }
}

test('registers the shipped chat-markdown skill with its body and metadata', () => {
  const { captured, unregistered, dispose, ctx } = skillsDouble()
  registerChatMarkdownSkill(ctx)

  assert.equal(captured.length, 1)
  const skill = captured[0]
  assert.ok(skill)
  assert.equal(skill.name, 'chat-markdown')
  assert.match(skill.description, /Markmap/u)
  assert.match(skill.whenToUse ?? '', /项目架构/u)
  assert.match(skill.content, /^# Chat Markdown rendering/mu)
  assert.doesNotMatch(skill.content, /^---/mu)
  assert.match(skill.content, /Do \*\*not\*\* build a project/u)
  assert.equal(skill.source, 'bundled')
  assert.equal(skill.provider, 'chat-markdown-it')
  assert.ok(skill.path?.endsWith('SKILL.md'))
  assert.equal(skill.resourceBase?.kind, 'directory')
  assert.equal(skill.invocation?.modelInvocable, true)

  assert.equal(unregistered(), false)
  dispose()
  assert.equal(unregistered(), true)
})

test('skips registration when the profile has no skill registry', () => {
  let effects = 0
  const ctx: SkillHostContext = {
    get: () => undefined,
    effect: () => {
      effects += 1
      return () => {}
    },
    logger: { warn: () => {} },
  }
  assert.doesNotThrow(() => registerChatMarkdownSkill(ctx))
  assert.equal(effects, 0)
})
