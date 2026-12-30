import { describe, expect, it } from 'vitest'
import { BUILT_IN_TEMPLATES } from '../src/shared/templates'

const byId = (id: string) => BUILT_IN_TEMPLATES.find((template) => template.id === id)!
const imageLayers = (id: string) => byId(id).layers.filter((layer) => layer.type === 'image')

describe('内置排版模板', () => {
  it('ids and names are unique', () => {
    expect(new Set(BUILT_IN_TEMPLATES.map((template) => template.id)).size).toBe(BUILT_IN_TEMPLATES.length)
    expect(new Set(BUILT_IN_TEMPLATES.map((template) => template.name)).size).toBe(BUILT_IN_TEMPLATES.length)
  })

  it('keeps every layer inside the canvas', () => {
    for (const template of BUILT_IN_TEMPLATES) {
      for (const layer of template.layers) {
        expect(layer.x).toBeGreaterThanOrEqual(0)
        expect(layer.y).toBeGreaterThanOrEqual(0)
        expect(layer.x + layer.width).toBeLessThanOrEqual(1.001)
        expect(layer.y + layer.height).toBeLessThanOrEqual(1.001)
      }
    }
  })

  it('provides multi-image long vertical strips', () => {
    const strips = BUILT_IN_TEMPLATES.filter((template) => template.id.startsWith('long-strip-'))
    expect(strips.length).toBeGreaterThanOrEqual(4)
    for (const strip of strips) {
      expect(strip.category).toBe('long_image')
      expect(strip.canvasHeight).toBeGreaterThanOrEqual(strip.canvasWidth * 3)
      expect(strip.layers.filter((layer) => layer.type === 'image').length).toBeGreaterThanOrEqual(3)
    }
    expect(imageLayers('long-strip-3')).toHaveLength(3)
    expect(imageLayers('long-strip-4')).toHaveLength(4)
    expect(imageLayers('long-strip-6')).toHaveLength(6)
    expect(imageLayers('long-strip-collage')).toHaveLength(7)
    expect(byId('long-strip-title').layers.some((layer) => layer.type === 'text')).toBe(true)
  })

  it('provides a variety of multi-image page layouts', () => {
    expect(imageLayers('three-horizontal')).toHaveLength(3)
    expect(imageLayers('three-vertical')).toHaveLength(3)
    expect(imageLayers('hero-three')).toHaveLength(4)
    expect(imageLayers('mosaic-four')).toHaveLength(4)
    expect(imageLayers('grid-five')).toHaveLength(5)
    expect(imageLayers('grid-nine')).toHaveLength(9)
    expect(imageLayers('card-four')).toHaveLength(4)
    expect(imageLayers('filmstrip-four')).toHaveLength(4)
  })
})
