// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyStyle, languageFromSearch, loadSettings, searchWithoutLanguage } from '../settings'

describe('天书 as the default style', () => {
  beforeEach(() => localStorage.clear())

  it('is the default for someone new', () => {
    expect(loadSettings().uiStyle).toBe('tianshu')
  })

  it('moves settings saved before it (经典 by default then) to 天书, once', () => {
    localStorage.setItem('chroniq-settings', JSON.stringify({ uiStyle: 'classic', language: 'en' }))
    const moved = loadSettings()
    expect(moved.uiStyle).toBe('tianshu')
    expect(moved.language).toBe('en')
  })

  it('keeps 经典 chosen after that', () => {
    loadSettings()
    localStorage.setItem('chroniq-settings', JSON.stringify({ uiStyle: 'classic' }))
    expect(loadSettings().uiStyle).toBe('classic')
  })
})

describe('the language a link asks for (?lang=)', () => {
  beforeEach(() => localStorage.clear())

  it('reads the three interface languages, spelled exactly', () => {
    expect(languageFromSearch('?lang=en')).toBe('en')
    expect(languageFromSearch('?lang=zh')).toBe('zh')
    expect(languageFromSearch('?lang=zh-Hant')).toBe('zh-Hant')
    expect(languageFromSearch('?utm_source=portfolio&lang=en')).toBe('en')
  })

  it('ignores anything else', () => {
    for (const search of ['', '?', '?lang=', '?lang', '?lang=fr', '?lang=EN', '?lang=zh-hant', '?lang=zh-CN', '?lang=en-US', '?language=en', '?lang=toString']) {
      expect(languageFromSearch(search), search).toBeNull()
    }
  })

  it('is the language for someone with no settings saved, and is saved for later visits', () => {
    expect(loadSettings('en').language).toBe('en')
    // Later, without the parameter (a reload, the installed app)
    expect(loadSettings().language).toBe('en')
    expect(loadSettings(languageFromSearch('?lang=fr')).language).toBe('en')
  })

  it('leaves the other settings as unsaved defaults', () => {
    loadSettings('en')
    expect(JSON.parse(localStorage.getItem('chroniq-settings')!)).toEqual({ language: 'en' })
  })

  it('opens in 简体 as before without it, or with an invalid value', () => {
    expect(loadSettings().language).toBe('zh')
    expect(loadSettings(languageFromSearch('?lang=fr')).language).toBe('zh')
    expect(localStorage.getItem('chroniq-settings')).toBeNull()
  })

  it('does not override a language already saved', () => {
    localStorage.setItem('chroniq-settings', JSON.stringify({ language: 'zh-Hant' }))
    expect(loadSettings('en').language).toBe('zh-Hant')
    // 简体 saved along with another setting counts as chosen too
    localStorage.setItem('chroniq-settings', JSON.stringify({ language: 'zh', theme: 'dark' }))
    expect(loadSettings('en').language).toBe('zh')
  })

  it('applies when what is saved has no valid language, keeping the rest', () => {
    localStorage.setItem('chroniq-settings', JSON.stringify({ language: 'fr', theme: 'dark' }))
    const settings = loadSettings('en')
    expect(settings.language).toBe('en')
    expect(settings.theme).toBe('dark')
    expect(loadSettings().theme).toBe('dark')
  })

  it('still holds for the visit when storage is unavailable', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } })
    try {
      expect(loadSettings('en').language).toBe('en')
      expect(loadSettings().language).toBe('zh')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('is dropped from the address, the rest of the query kept', () => {
    expect(searchWithoutLanguage('?lang=en')).toBe('')
    expect(searchWithoutLanguage('?lang=fr')).toBe('')
    expect(searchWithoutLanguage('?a=1&lang=en&b=2')).toBe('?a=1&b=2')
    expect(searchWithoutLanguage('?a=1')).toBe('?a=1')
    expect(searchWithoutLanguage('')).toBe('')
  })
})

describe('applyStyle', () => {
  const root = document.documentElement
  beforeEach(() => {
    delete root.dataset.theme
    delete root.dataset.style
  })

  it('draws 天书’s pages by night, and leaves the others to the colour mode', () => {
    applyStyle('tianshu', 'bazi', 'light')
    expect([root.dataset.style, root.dataset.theme]).toEqual(['east', 'dark'])
    applyStyle('tianshu', 'oracle', 'light')
    expect([root.dataset.style, root.dataset.theme]).toEqual([undefined, 'light'])
    applyStyle('tianshu', 'oracle', 'system')
    expect(root.dataset.theme).toBeUndefined()
  })

  it('keeps a night page (问事 as the 3D table) dark in either style, in the east’s warm night with 天书', () => {
    for (const style of ['tianshu', 'classic'] as const) {
      applyStyle(style, 'oracle', 'light', true)
      expect([root.dataset.style, root.dataset.theme]).toEqual([style === 'tianshu' ? 'east' : undefined, 'dark'])
    }
  })
})

