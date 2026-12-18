import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  DEFAULT_DELAY_MS,
  FIXTURE_ROUTE_PATH,
  BUILTIN_DEMO_MARKER,
  loadFixtures,
  parseFixtureSelection,
  selectFixtures,
  executeChatDevCommand,
  provisionDemoFixtures,
  apply,
} from '../src/index.ts'
import type { DevtoolsHostContext } from '../src/index.ts'

test('loads .md fixtures in natural filename order without transforming them', async () => {
  const fixtures = await loadFixtures()
  assert.deepEqual(
    fixtures.map(fixture => fixture.file),
    [
      '01-basic.md',
      '02-callouts-and-math.md',
      '03-mermaid.md',
      '04-markmap.md',
      '05-react.md',
      '06-demo-basic.md',
      '07-demo-protocol.md',
    ],
  )
  assert.equal(fixtures[0]?.name, '01-basic')
  assert.match(fixtures[0]?.markdown ?? '', /# chat-markdown-it fixture/u)
  assert.match(fixtures[4]?.markdown ?? '', /::: react/u)
  assert.match(fixtures[5]?.markdown ?? '', /:::demo\r?\nd-chatdevbasic/u)
  assert.match(fixtures[6]?.markdown ?? '', /:::demo\r?\nd-chatdevprotocol/u)
})

test('parses /chat-dev selection arguments', () => {
  assert.deepEqual(parseFixtureSelection(''), { kind: 'all' })
  assert.deepEqual(parseFixtureSelection(' all '), { kind: 'all' })
  assert.deepEqual(parseFixtureSelection('list'), { kind: 'list' })
  assert.deepEqual(parseFixtureSelection('stop'), { kind: 'stop' })
  assert.deepEqual(parseFixtureSelection('03-mermaid, 05-react.md'), {
    kind: 'names',
    names: ['03-mermaid', '05-react'],
  })
})

test('selects matching fixtures while keeping their file order', async () => {
  const fixtures = await loadFixtures()
  assert.equal(selectFixtures(fixtures, { kind: 'all' }).length, fixtures.length)
  assert.deepEqual(
    selectFixtures(fixtures, { kind: 'names', names: ['05-react.md', '01-basic'] }).map(fixture => fixture.name),
    ['01-basic', '05-react'],
  )
})

test('chat-dev command succeeds without model work and reports bad names', async () => {
  const all = await executeChatDevCommand('')
  assert.equal(all.kind, 'success')
  assert.match(all.text, /replaying 7 fixture/u)

  const list = await executeChatDevCommand('list')
  assert.match(list.text, /01-basic\.md/u)

  const one = await executeChatDevCommand('05-react')
  assert.match(one.text, /replaying 1 fixture/u)

  const missing = await executeChatDevCommand('does-not-exist')
  assert.equal(missing.kind, 'error')
  assert.match(missing.text, /no fixture matches/u)
})

test('registers the fixture descriptor route with the current payload', async () => {
  let route: { path: string; handler: (req: { method: string }, res: any) => Promise<void> | void } | undefined
  let command: { name: string; handler: (input: { rawInput: string }) => Promise<unknown> | unknown } | undefined
  const ctx: DevtoolsHostContext = {
    commands: {
      register(definition) {
        command = definition as unknown as typeof command
        return () => {}
      },
    },
    webServer: {
      register(next) {
        route = next as unknown as typeof route
        return () => {}
      },
    },
    effect(callback) {
      callback()
      return () => {}
    },
  }
  apply(ctx)
  assert.equal(command?.name, 'chat-dev')
  assert.equal(route?.path, FIXTURE_ROUTE_PATH)
  let status = 0
  let body = ''
  const headers: Record<string, string> = {}
  await route?.handler({ method: 'GET' }, {
    writeHead(nextStatus: number, nextHeaders: Record<string, string>) {
      status = nextStatus
      Object.assign(headers, nextHeaders)
    },
    end(nextBody: string) { body = nextBody },
  })
  assert.equal(status, 200)
  assert.equal(headers['content-type'], 'application/json; charset=utf-8')
  const payload = JSON.parse(body) as { fixtures: { file: string }[]; delayMs: number }
  assert.equal(payload.fixtures[0]?.file, '01-basic.md')
  assert.equal(payload.fixtures.length, 7)
  assert.equal(payload.delayMs, DEFAULT_DELAY_MS)
})

test('provisions bundled demo sites into the profile demo root', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'dsh-chat-devtools-profile-'))
  const result = await provisionDemoFixtures(profile)
  assert.deepEqual(result, { provisioned: ['d-chatdevbasic', 'd-chatdevprotocol'], conflicts: [] })
  const basic = join(profile, 'demo', 'chat-devtools', 'd-chatdevbasic')
  const protocol = join(profile, 'demo', 'chat-devtools', 'd-chatdevprotocol')
  assert.match(await readFile(join(basic, 'dist', 'index.html'), 'utf8'), /basic demo fixture/u)
  assert.match(await readFile(join(basic, 'dist', 'assets', 'app.js'), 'utf8'), /script ran/u)
  assert.match(await readFile(join(protocol, 'dist', 'index.html'), 'utf8'), /protocol demo fixture/u)
  assert.equal((await readFile(join(basic, BUILTIN_DEMO_MARKER), 'utf8')).length > 0, true)

  await writeFile(join(basic, 'dist', 'index.html'), 'stale')
  const again = await provisionDemoFixtures(profile)
  assert.deepEqual(again.provisioned, ['d-chatdevbasic', 'd-chatdevprotocol'])
  assert.match(await readFile(join(basic, 'dist', 'index.html'), 'utf8'), /basic demo fixture/u)
})

test('does not overwrite a non-empty demo directory it does not own', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'dsh-chat-devtools-profile-'))
  const target = join(profile, 'demo', 'chat-devtools', 'd-chatdevbasic')
  await mkdir(target, { recursive: true })
  await writeFile(join(target, 'custom.txt'), 'mine')
  const result = await provisionDemoFixtures(profile)
  assert.deepEqual(result.conflicts, ['d-chatdevbasic'])
  assert.equal(await readFile(join(target, 'custom.txt'), 'utf8'), 'mine')

  const blocked = await executeChatDevCommand('01-basic', profile)
  assert.equal(blocked.kind, 'error')
  assert.match(blocked.text, /demo id conflict/u)
  const list = await executeChatDevCommand('list', profile)
  assert.equal(list.kind, 'success')
})
