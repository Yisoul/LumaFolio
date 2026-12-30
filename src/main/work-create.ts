import type { CreateWorkRequest } from '../shared/api'
import type { OutputMode, TemplateDefinition } from '../shared/types'
import type { AppDatabase } from './database'

/** 按模板创建一套排版作品：图片层按顺序填入相册里的照片，文字层原样保留。 */
export function createWorkFromTemplate(db: AppDatabase, request: CreateWorkRequest) {
  const template = db.listTemplates()
    .map((item) => item.payload as TemplateDefinition)
    .find((item) => item.id === request.templateId)
  const outputMode = template?.category ?? request.outputMode ?? 'pages'
  const work = db.createWork({
    albumId: request.albumId,
    name: request.name,
    outputMode: outputMode as OutputMode,
    canvasWidth: request.canvasWidth ?? template?.canvasWidth ?? 1080,
    canvasHeight: request.canvasHeight ?? template?.canvasHeight ?? 1440,
    background: request.background ?? template?.background ?? '#ffffff'
  })
  const page = db.createPage(work.id, 0, template?.background ?? work.background)
  const allAssets = db.listAlbumAssets(request.albumId).map((item) => item.assetId)
  // 传了 assetIds 就只排这些照片（保持相册里的顺序）；没传或都不在相册里则用整个相册。
  const wanted = request.assetIds && request.assetIds.length > 0 ? new Set(request.assetIds) : null
  const picked = wanted ? allAssets.filter((assetId) => wanted.has(assetId)) : allAssets
  const albumAssets = (picked.length > 0 ? picked : allAssets).map((assetId) => ({ assetId }))
  let imageIndex = 0

  for (const layer of template?.layers ?? []) {
    if (layer.type === 'image') {
      const asset = albumAssets[imageIndex++]?.assetId ?? null
      db.createImageLayer(page.id, {
        assetId: asset,
        x: layer.x,
        y: layer.y,
        width: layer.width,
        height: layer.height,
        rotation: layer.rotation,
        zIndex: layer.zIndex,
        fit: layer.style.fit === 'contain' ? 'contain' : 'cover',
        radius: typeof layer.style.radius === 'number' ? layer.style.radius : 0
      })
    } else {
      db.createTextLayer(page.id, {
        x: layer.x,
        y: layer.y,
        width: layer.width,
        height: layer.height,
        rotation: layer.rotation,
        zIndex: layer.zIndex,
        text: layer.text ?? '{{album}}',
        fontSize: typeof layer.style.fontSize === 'number' ? layer.style.fontSize : 56,
        color: typeof layer.style.color === 'string' ? layer.style.color : '#111111',
        fontFamily: typeof layer.style.fontFamily === 'string' ? layer.style.fontFamily : 'Microsoft YaHei',
        fontWeight: typeof layer.style.fontWeight === 'string' ? layer.style.fontWeight : 'normal',
        align: layer.style.align === 'center' || layer.style.align === 'right' ? layer.style.align : 'left',
        letterSpacing: typeof layer.style.letterSpacing === 'number' ? layer.style.letterSpacing : 0,
        lineHeight: typeof layer.style.lineHeight === 'number' ? layer.style.lineHeight : 1.2
      })
    }
  }

  const document = db.getWorkDocument(work.id)
  if (!document) throw new Error('作品不存在')
  return document
}
