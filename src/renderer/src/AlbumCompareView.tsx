import { useEffect, useState } from 'react'
import type { Album, MediaAssetSummary } from '../../shared/types'
import { errorMessage, fileName, ratingStars, thumbnailUrl } from './helpers'
import { IconClose } from './icons'

interface CompareColumn {
  album: Album
  assets: MediaAssetSummary[]
}

/** 多相册并排对比：每个相册一列，各自滚动，方便挑出要保留 / 删除的照片。 */
export default function AlbumCompareView(props: {
  albums: Album[]
  onClose: () => void
  onToast: (toast: { kind: 'info' | 'error'; text: string }) => void
}) {
  const [columns, setColumns] = useState<CompareColumn[]>([])
  const [loading, setLoading] = useState(true)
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

  return (
    <div className="compare-shell" role="dialog" aria-label="相册对比">
      <header className="compare-header">
        <strong>相册对比</strong>
        <span>并排查看 {props.albums.length} 个相册</span>
        <button type="button" className="icon-button" title="关闭对比（Esc）" aria-label="关闭对比" onClick={props.onClose}><IconClose size={16} /></button>
      </header>
      <div className="compare-body">
        {columns.map((column) => (
          <section className="compare-column" key={column.album.id}>
            <header>
              <strong title={column.album.name}>{column.album.name}</strong>
              <span>{column.assets.length} 张</span>
            </header>
            <div className="compare-grid">
              {column.assets.map((asset) => (
                <figure className="compare-tile" key={asset.id} title={fileName(asset.primaryPath)}>
                  <img src={thumbnailUrl(asset.id, 480)} alt={fileName(asset.primaryPath)} loading="lazy" decoding="async" />
                  <figcaption>
                    <span className="tile-name">{fileName(asset.primaryPath)}</span>
                    {asset.rating > 0 && <span className="tile-stars" title={'相机内评星 ' + asset.rating + ' 星'}>{ratingStars(asset.rating)}</span>}
                  </figcaption>
                </figure>
              ))}
              {!loading && column.assets.length === 0 && <p className="subtle">这个相册还没有照片。</p>}
            </div>
          </section>
        ))}
        {loading && columns.length === 0 && <p className="subtle">正在读取相册…</p>}
      </div>
    </div>
  )
}
