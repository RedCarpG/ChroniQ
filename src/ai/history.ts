// AI 解读 kept in this browser: each conversation under its first message (the chart or day it is
// about, in its language), so leaving the page and coming back finds it again, and another chart or
// day starts afresh. Only the latest few are kept.
//
// A conversation is a few rounds (docs/rfc/RFC-ai-followup.md §6): each round its 方面 and time, the
// question that started it, and its turns. Kept under `chroniq-ai-rounds`; a conversation only under the
// older `chroniq-ai-chats` (one round, as the released site still writes it) is read as one round, and
// that key is never written here: the preview and the released site share this storage (§6.2).
import type { AiFocus } from './focus'
import type { AiTurn } from './stream'

const KEY = 'chroniq-ai-rounds'
const OLD_KEY = 'chroniq-ai-chats'
const KEEP = 20
/** Rounds in a conversation at most; more, and the earliest go (§6.1) */
export const MAX_ROUNDS = 12

/** A conversation as the older key keeps it: one round */
export interface AiChat {
  turns: AiTurn[]
  /** The question asked with the first message, if any */
  asked: string
  /** The 方面 and time it was asked about, when not the whole reading */
  focus?: AiFocus
  /** When it was last added to, ms */
  at: number
}

export interface AiRound {
  /** The 方面 and time of this round (none for the whole reading) */
  focus?: AiFocus
  /** The question that started it: the first, or the follow-up a time or 方面 was read off */
  asked: string
  /** The first message (the program's summary), the reading, then the follow-ups and answers */
  turns: AiTurn[]
  /** One line of where it came out (方向 and the 结论's first line), told to the chat of later rounds */
  gist?: string
  at: number
}

export interface AiRounds {
  rounds: AiRound[]
  /** Earlier rounds let go past MAX_ROUNDS */
  dropped?: number
  at: number
}

/** A short, stable name for a conversation's first message (FNV-1a over its text) */
export function chatKey(lang: string, prompt: string): string {
  let h = 0x811c9dc5
  const s = `${lang}\n${prompt}`
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36) + s.length.toString(36)
}

function readAll<T>(key: string): Record<string, T> {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null')
    return raw && typeof raw === 'object' ? (raw as Record<string, T>) : {}
  } catch {
    return {}
  }
}

const answered = (turns: unknown): turns is AiTurn[] => Array.isArray(turns) && turns.length > 1

/** A conversation as the older key kept it (read only) */
export function loadChat(lang: string, prompt: string): AiChat | null {
  const chat = readAll<AiChat>(OLD_KEY)[chatKey(lang, prompt)]
  return chat && answered(chat.turns) ? chat : null
}

/**
 * A conversation's rounds: from the key of rounds, else the older key's conversation as one round.
 * One cleared here is kept as no rounds, so the older key's copy is not read back.
 */
export function loadRounds(lang: string, prompt: string): AiRounds | null {
  const kept = readAll<AiRounds>(KEY)[chatKey(lang, prompt)]
  if (kept && Array.isArray(kept.rounds)) {
    const rounds = kept.rounds.filter((r) => r && answered(r.turns))
    return rounds.length ? { rounds, ...(kept.dropped ? { dropped: kept.dropped } : {}), at: kept.at } : null
  }
  const old = loadChat(lang, prompt)
  if (!old) return null
  return { rounds: [{ asked: old.asked ?? '', turns: old.turns, ...(old.focus ? { focus: old.focus } : {}), at: old.at }], at: old.at }
}

function writeAll(all: Record<string, AiRounds>) {
  // The latest few, the oldest let go (stored in order, oldest first)
  const kept = Object.entries(all)
    .map((entry, i) => ({ entry, i }))
    .sort((x, y) => y.entry[1].at - x.entry[1].at || y.i - x.i)
    .slice(0, KEEP)
    .reverse()
    .map(({ entry }) => entry)
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(kept)))
  } catch {
    // storage full or unavailable: it lasts for this visit
  }
}

/** Keeps a conversation's answered rounds, at most MAX_ROUNDS: the earliest let go, and counted */
export function saveRounds(lang: string, prompt: string, conv: { rounds: AiRound[]; dropped?: number }): void {
  const all = readAll<AiRounds>(KEY)
  const key = chatKey(lang, prompt)
  const rounds = conv.rounds.filter((r) => answered(r.turns))
  const over = Math.max(0, rounds.length - MAX_ROUNDS)
  const dropped = (conv.dropped ?? 0) + over
  // Moved to the end, so of two saved in the same millisecond the later one counts as the newer
  delete all[key]
  all[key] = { rounds: rounds.slice(over), ...(dropped ? { dropped } : {}), at: Date.now() }
  writeAll(all)
}

/** Clears a conversation: kept as no rounds, so the older key's copy (never written here) stays unread */
export function forgetRounds(lang: string, prompt: string): void {
  const all = readAll<AiRounds>(KEY)
  const key = chatKey(lang, prompt)
  delete all[key]
  all[key] = { rounds: [], at: Date.now() }
  writeAll(all)
}
