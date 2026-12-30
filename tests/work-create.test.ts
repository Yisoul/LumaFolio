import { describe, expect, it } from 'vitest'
import { AppDatabase } from '../src/main/database'
import { createWorkFromTemplate } from '../src/main/work-create'
import { BUILT_IN_TEMPLATES } from '../src/shared/templates'

function seededDb(): { db: AppDatabase; albumId: string; assetIds: string[] } {
  const db = new AppDatabase(':memory:')
  db.migrate()
  for (const template of BUILT_IN_TEMPLATES) {
    db.saveTemplate({ id: 'builtin:' + template.id, name: template.name, payload: template, isBuiltin: true })
  }
  const album = db.createAlbum('测试相册')
  const root = db.createSourceRoot('D:\\p')
  const assetIds = ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg'].map((name, index) => db.upsertMediaLocation({
    rootId: root.id, absolutePath: 'D:\\p\\' + name, relativePath: name, contentHash: 'hash-' + index,
    sizeBytes: 1, modifiedAt: 1, width: 100, height: 100, format: 'jpeg', orientation: 'landscape'
  }).assetId)
  for (const assetId of assetIds) db.addAssetToAlbum(album.id, assetId)
  return { db, albumId: album.id, assetIds }
}

describe('createWorkFromTemplate', () => {
  it('fills image slots with the whole album in order', () => {
    const { db, albumId, assetIds } = seededDb()

    const document = createWorkFromTemplate(db, { albumId, name: '九宫格作品', outputMode: 'pages', templateId: 'grid-nine' })

    const layers = document.pages[0].layers
    expect(layers).toHaveLength(9)
    expect(layers.slice(0, 4).map((layer) => layer.assetId)).toEqual(assetIds)
    expect(layers.slice(4).every((layer) => layer.assetId === null)).toBe(true)
  })

  it('only lays out the selected photos when assetIds is provided', () => {
    const { db, albumId, assetIds } = seededDb()

    const document = createWorkFromTemplate(db, { albumId, name: '选中排版', outputMode: 'pages', templateId: 'grid-four', assetIds: [assetIds[2], assetIds[0]] })

    const layers = document.pages[0].layers
    // 保持相册里的顺序：a 在 c 前面
    expect(layers.map((layer) => layer.assetId)).toEqual([assetIds[0], assetIds[2], null, null])
  })

  it('creates long vertical strip works with the template canvas size', () => {
    const { db, albumId } = seededDb()

    const document = createWorkFromTemplate(db, { albumId, name: '长竖条', outputMode: 'pages', templateId: 'long-strip-3' })

    expect(document.work.outputMode).toBe('long_image')
    expect([document.work.canvasWidth, document.work.canvasHeight]).toEqual([1080, 4320])
    expect(document.pages[0].layers).toHaveLength(3)
  })
})
