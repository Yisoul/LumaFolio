import { useEffect, useRef, useState } from 'react'
import type { Album, MediaAssetSummary } from '../../shared/types'
import { errorMessage, fileName, ratingStars, thumbnailUrl, videoUrl } from './helpers'
import { IconClose, IconPlay } from './icons'
import { isVideoFormat } from '../../shared/media'

interface CompareColumn {
  album: Album
  assets: MediaAssetSummary[]
}

/** 拖动照片时携带的数据类型（Chromium 在 dragOver 阶段只暴露 types，不暴露内容）。 */
const DRAG_TYPE = 'application/x-luma-compare-asset'

/** 多相册并排对比：每个相册一列，各自滚动，方便挑出要保留 / 删除的照片。 */
export default function AlbumCompareView(props: {
  albums: Album[]
  onClose: () => void
  /** 移动成功后通知外层刷新相册（封面、更新时间会变）。 */
  onMoved?: () => void | Promise<void>
  onToast: (toast: { kind: 'info' | 'error'; text: string }) => void
}) {
  const [columns, setColumns] = useState<CompareColumn[]>([])
  const [loading, setLoading] = useState(true)
  const [dragging, setDragging] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const movingRef = useRef(false)
  const key = props.albums.map((album) => album.id).join('|')

  useEffect(() => {
    let alive = true
    setLoading(true)
    Promise.all(props.albums.map(async (album) => ({ album, assets: await window.albumApi.albums.listAssets(album.id) })))
      .then((result) => { if (alive) setColumns(result) })
      .catch((error) => { if (alive) props.onToast({ kind: 'error', text: errorMessage(error) }) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
    // 只按相册 id 组合变化重新加载，父组件重渲染不会重复拉取。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') props.onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [props.onClose])

  const move = async (assetId: string, fromAlbumId: string, toAlbumId: string): Promise<void> => {
    if (fromAlbumId === toAlbumId || movingRef.current) return
    const source = columns.find((column) => column.album.id === fromAlbumId)
    const asset = source?.assets.find((item) => item.id === assetId)
    if (!asset) return
    const snapshot = columns
    // 乐观更新：先挪到目标列，接口失败再回滚。
    setColumns(columns.map((column) => {
      if (column.album.id === fromAlbumId) return { ...column, assets: column.assets.filter((item) => item.id !== assetId) }
      if (column.album.id === toAlbumId) return { ...column, assets: [...column.assets.filter((item) => item.id !== assetId), asset] }
      return column
    }))
    movingRef.current = true
    try {
      await window.albumApi.albums.moveAssets(fromAlbumId, toAlbumId, [assetId])
      await props.onMoved?.()
    } catch (error) {
      setColumns(snapshot)
      props.onToast({ kind: 'error', text: errorMessage(error) })
    } finally {
      movingRef.current = false
    }
  }

  const onDragStart = (event: React.DragEvent, assetId: string, albumId: string): void => {
    const payload = JSON.stringify({ assetId, albumId })
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(DRAG_TYPE, payload)
    event.dataTransfer.setData('text/plain', payload)
    setDragging(assetId)
  }
  const onDragEnd = (): void => { setDragging(null); setDropTarget(null) }
  const onDragOver = (event: React.DragEvent, albumId: string): void => {
    const types = Array.from(event.dataTransfer.types ?? [])
    if (!types.includes(DRAG_TYPE) && !types.includes('text/plain')) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    if (dropTarget !== albumId) setDropTarget(albumId)
  }
  const onDrop = (event: React.DragEvent, toAlbumId: string): void => {
    event.preventDefault()
    setDropTarget(null)
    setDragging(null)
    const raw = event.dataTransfer.getData(DRAG_TYPE) || event.dataTransfer.getData('text/plain')
    try {
      const data = JSON.parse(raw) as { assetId?: string; albumId?: string }
      if (data.assetId && data.albumId) void move(data.assetId, data.albumId, toAlbumId)
    } catch {
      // 拖进来的不是照片，忽略。
    }
  }

  return (
    <div className="compare-shell" role="dialog" aria-label="相册对比">
      <header className="compare-header">
        <strong>相册对比</strong>
        <span>并排查看 {props.albums.length} 个相册</span>
        <span className="compare-hint">把照片拖到另一个相册即可移动过去</span>
        <button type="button" className="icon-button" title="关闭对比（Esc）" aria-label="关闭对比" onClick={props.onClose}><IconClose size={16} /></button>
      </header>
      <div className="compare-body">
        {columns.map((column) => (
          <section
            className={'compare-column' + (dropTarget === column.album.id ? ' drop-target' : '')}
            key={column.album.id}
            onDragOver={(event) => onDragOver(event, column.album.id)}
            onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropTarget((current) => current === column.album.id ? null : current) }}
            onDrop={(event) => onDrop(event, column.album.id)}
          >
            <header>
              <strong title={column.album.name}>{column.album.name}</strong>
              <span>{column.assets.length} 张</span>
            </header>
            <div className="compare-grid">
              {column.assets.map((asset) => {
                const video = isVideoFormat(asset.format)
                return (
                  <figure
                    className={'compare-tile' + (dragging === asset.id ? ' dragging' : '')}
                    key={asset.id}
                    draggable
                    title={fileName(asset.primaryPath) + '（拖到其他相册即可移动）'}
                    onDragStart={(event) => onDragStart(event, asset.id, column.album.id)}
                    onDragEnd={onDragEnd}
                  >
                    {video
                      ? <>
                        <video src={videoUrl(asset.id) + '#t=0.1'} preload="metadata" muted playsInline aria-label={fileName(asset.primaryPath)} />
                        <span className="tile-play" aria-hidden="true"><IconPlay size={14} /></span>
                      </>
                      : <img src={thumbnailUrl(asset.id, 480)} alt={fileName(asset.primaryPath)} loading="lazy" decoding="async" draggable={false} />}
                    <figcaption>
                      <span className="tile-name">{fileName(asset.primaryPath)}</span>
                      {asset.rating > 0 && <span className="tile-stars" title={'相机内评星 ' + asset.rating + ' 星'}>{ratingStars(asset.rating)}</span>}
                    </figcaption>
                  </figure>
                )
              })}
              {!loading && column.assets.length === 0 && <p className="subtle">这个相册还没有照片。</p>}
            </div>
          </section>
        ))}
        {loading && columns.length === 0 && <p className="subtle">正在读取相册…</p>}
      </div>
    </div>
  )
}
