export type Act = 'idle' | 'done' | 'think' | 'edit' | 'run' | 'search' | 'ask' | 'compact'

export type Buddy = { act: Act; helpers: number; errors: number; tired: number; jobs?: string[] }

declare module 'claude-code' {
  interface PluginState {
    'herdr-buddy': { buddy: Buddy; isInHerdr: boolean }
  }
}
