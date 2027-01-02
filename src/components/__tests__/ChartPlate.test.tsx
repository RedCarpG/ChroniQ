// @vitest-environment happy-dom
import './dom'
import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { ChartPlate } from '../chartParts'

it('lets the pointer through: its light lies over the buttons round the chart', () => {
  const { container } = render(
    <svg>
      <ChartPlate c={324} r={300} />
    </svg>,
  )
  expect(container.querySelector('image')!.style.pointerEvents).toBe('none')
})
