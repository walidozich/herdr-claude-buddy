import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Act, Buddy } from '../types'

const START: Buddy = { act: 'idle', helpers: 0, errors: 0, tired: 0 }
const buddy = atom({ plugin: 'herdr-buddy', key: 'buddy' } as const, START)
const isInHerdr = atom({ plugin: 'herdr-buddy', key: 'isInHerdr' } as const, false)

// Read by the Herdr mod claude-buddy (signal.js), which counts these: keep the two in step.
const ACTS: readonly Act[] = ['idle', 'done', 'think', 'edit', 'run', 'search', 'ask', 'compact']
const BLANK = '\u2800'
const MARK = 8
const ERRORS = 8
const MOST_JOBS = 5

const SEARCHES = new Set(['Read', 'Grep', 'Glob', 'LSP', 'WebFetch', 'WebSearch', 'ToolSearch'])
const EDITS = new Set(['Edit', 'Write', 'NotebookEdit'])

const actOf = (tool: string): Act =>
  EDITS.has(tool) ? 'edit' : SEARCHES.has(tool) ? 'search' : tool === 'AskUserQuestion' ? 'ask' : 'run'

// What a call left running behind the conversation: a shell's task, or a monitor's.
const jobOf = (result: unknown): string | undefined => {
  const r = result as { backgroundTaskId?: unknown; taskId?: unknown; timeoutMs?: unknown } | null | undefined
  const id = r?.backgroundTaskId ?? (r?.timeoutMs === undefined ? undefined : r.taskId)

  return typeof id === 'string' ? id : undefined
}

// The notice Claude Code writes when a task is over. A monitor's events carry no status.
const ENDED = /<task-id>([^<]+)<\/task-id>(?:(?!<\/task-notification>)[^])*?<status>(?:completed|failed|killed)<\/status>/g

const tiredOf = (percent: number) => (percent >= 90 ? 2 : percent >= 75 ? 1 : 0)

export const register: Register = on => {
  // Tools the main conversation is running, oldest first.
  let running: { id: number; act: Act }[] = []
  let helpers: string[] = []
  let calls = 0

  on('session.start', async ($, e, next) => {
    const terminal = await $.env.get('HC_TERMINAL_ID')
    await update($, isInHerdr, () => Boolean(terminal))

    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId) {
      const id = e.agentId
      helpers = [...helpers.filter(h => h !== id), id]
      await update($, buddy, b => ({ ...b, helpers: helpers.length }))
    } else {
      running = []
      await update($, buddy, b => ({ ...b, act: 'think' as const }))
    }

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    if (e.agentId) {
      return next(e)
    }

    calls += 1
    const id = calls
    const act = actOf(String(e.tool))
    running = [...running, { id, act }]
    await update($, buddy, b => ({ ...b, act }))
    let isError = false
    let job: string | undefined

    try {
      const result = await next(e)
      isError = result.isError === true
      job = jobOf(result.result)

      return result
    } finally {
      running = running.filter(r => r.id !== id)
      const now = running.at(-1)?.act ?? 'think'
      const started = job
      await update($, buddy, b => ({
        ...b,
        act: now,
        errors: b.errors + (isError ? 1 : 0),
        jobs: started ? [...(b.jobs ?? []).filter(j => j !== started), started] : b.jobs,
      }))
    }
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId) {
      helpers = helpers.filter(h => h !== e.agentId)
      await update($, buddy, b => ({ ...b, helpers: helpers.length }))
    } else {
      running = []
      const act: Act = e.reason === 'answer' ? 'done' : 'idle'
      await update($, buddy, b => ({ ...b, act, errors: b.errors + (e.reason === 'error' ? 1 : 0) }))
    }

    return next(e)
  })

  on('session.append', async ($, e, next) => {
    const { jobs = [] } = await read($, buddy)
    if (jobs.length > 0) {
      const ended = new Set([...JSON.stringify(e.message).matchAll(ENDED)].map(m => m[1]))
      if (jobs.some(j => ended.has(j))) {
        await update($, buddy, b => ({ ...b, jobs: (b.jobs ?? []).filter(j => !ended.has(j)) }))
      }
    }

    return next(e)
  })

  on('session.compact', async ($, e, next) => {
    // Made ahead of time, while the conversation goes on: nothing to act out.
    if (e.trigger === 'precompute' || e.agentId) {
      return next(e)
    }

    const { act: before } = await read($, buddy)
    await update($, buddy, b => ({ ...b, act: 'compact' as const }))
    try {
      return await next(e)
    } finally {
      await update($, buddy, b => (b.act === 'compact' ? { ...b, act: before === 'compact' ? ('idle' as const) : before } : b))
    }
  })

  // Claude Code's own list, each time a turn ends: it also knows of a job the person stopped.
  on('classic.Stop', async ($, e, next) => {
    if (e.background_tasks) {
      const jobs = e.background_tasks.filter(t => t.type !== 'subagent').map(t => t.id)
      await update($, buddy, b => ({ ...b, jobs }))
    }

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const five = e.rateLimits.find(l => l.kind === 'five_hour')
    if (five) {
      await update($, buddy, b => ({ ...b, tired: tiredOf(five.percentUsed) }))
    }

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const hasRoom = e.props.maxRows >= 6
    if (e.surface !== 'terminal' || e.props.hasSurvey || !hasRoom || !(await read($, isInHerdr))) {
      return next(e)
    }

    const b = await read($, buddy)
    const { Box, Text } = $.ui.resolve(e)
    const row = (n: number) => BLANK.repeat(MARK + n)

    return (
      <Box flexDirection="column">
        <Text>{row(ACTS.indexOf(b.act))}</Text>
        <Text>{row(Math.min(b.helpers, 9))}</Text>
        <Text>{row(b.errors % ERRORS)}</Text>
        <Text>{row(b.tired + 3 * Math.min(b.jobs?.length ?? 0, MOST_JOBS))}</Text>
      </Box>
    )
  })
}
