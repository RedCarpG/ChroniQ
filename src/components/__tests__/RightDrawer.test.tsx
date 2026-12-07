// @vitest-environment happy-dom
import './dom'
import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DRAWER_WIDTH_KEY, RightDrawer, useDrawerCovers } from '../RightDrawer'
import { narrowScreen } from './aiFake'

/** Says whether the drawer it is in lies over the page */
function Covers() {
  return <p className="covers">{String(useDrawerCovers())}</p>
}
const setUp = () => {
  render(
    <RightDrawer label="解读">
      <Covers />
    </RightDrawer>,
  )
  fireEvent.click(document.querySelector('.right-drawer-handle')!)
}
const button = () => document.querySelector<HTMLButtonElement>('.right-drawer-width')!
const covers = () => document.querySelector('.covers')!.textContent
const root = () => document.documentElement.classList

describe('RightDrawer width (docs/rfc/RFC-ai-followup.md §2)', () => {
  it('opens at half beside the page on a wide screen, and goes full over it by the button', () => {
    setUp()
    expect(document.querySelector('.right-drawer.full')).toBeNull()
    expect(button().title).toBe('全屏')
    expect(covers()).toBe('false')
    expect(root().contains('right-open')).toBe(true)
    expect(root().contains('right-full')).toBe(false)

    fireEvent.click(button())
    expect(document.querySelector('.right-drawer.full')).not.toBeNull()
    expect(button().title).toBe('半屏')
    // full lies over the page: the page does not make room for it
    expect(covers()).toBe('true')
    expect(root().contains('right-full')).toBe(true)
    expect(localStorage.getItem(DRAWER_WIDTH_KEY)).toBe('full')

    // folded, nothing is left on <html>; Escape folds it at full too
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.querySelector('.right-drawer.open')).toBeNull()
    expect(root().contains('right-open')).toBe(false)
    expect(root().contains('right-full')).toBe(false)
  })

  it('keeps the width: full opens full again, and back to half is kept too', () => {
    localStorage.setItem(DRAWER_WIDTH_KEY, 'full')
    setUp()
    expect(document.querySelector('.right-drawer.full')).not.toBeNull()
    fireEvent.click(button())
    expect(localStorage.getItem(DRAWER_WIDTH_KEY)).toBe('half')
    expect(covers()).toBe('false')
  })

  it('reads a width it does not know as half', () => {
    localStorage.setItem(DRAWER_WIDTH_KEY, '"full"')
    setUp()
    expect(document.querySelector('.right-drawer.full')).toBeNull()
    expect(covers()).toBe('false')
  })

  it('on a narrow screen lies over the page either way, and goes back from full by 还原', () => {
    const wide = narrowScreen()
    try {
      setUp()
      expect(covers()).toBe('true')
      expect(button().title).toBe('全屏')
      fireEvent.click(button())
      expect(button().title).toBe('还原')
      expect(covers()).toBe('true')
    } finally {
      wide()
    }
  })
})
