import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Album, MediaAssetSummary, SearchFilters } from '../../shared/types'
import Lightbox from './Lightbox'
import { IconClose, IconPlay } from './icons'
import { isVideoFormat } from '../../shared/media'
import { useShortcut } from './shortcuts'
import { TEMP_ALBUM_PREFIX, pickLatestTempAlbum } from './temp-album'
import {
  RATING_FILTER_OPTIONS, errorMessage, formatCamera, ratingFilterPatch, ratingStars, thumbnailUrl, videoUrl
} from './helpers'

export interface WaterfallLibrarySource {
  kind: 'library'
  title: string
  filters: Omit<SearchFilters, 'limit' | 'offset'>
}

export interface WaterfallAssetsSource {
  kind: 'assets'
  title: string
  assets: MediaAssetSummary[]
}

export type WaterfallSource = WaterfallLibrarySource | WaterfallAssetsSource

interface WaterfallViewProps {
  source: WaterfallSource
  onClose: () => void
  onToast: (toast: { kind: 'info' | 'error'; text: string }) => void
  /** 新建临时相册后通知外层刷新相册列表。 */
  onAlbumsChanged?: () => void | Promise<void>
}

const PAGE_SIZE = 120
const LOAD_MORE_MARGIN = 480
const MIN_COLUMN_WIDTH = 140
const MAX_COLUMN_WIDTH = 560
const COLUMN_WIDTH_STEP = 20

type MarkFilter = 'all' | 'marked' | 'unmarked'

export default function WaterfallView(props: WaterfallViewProps) {
  const source = props.source
  const isLibrary = source.kind === 'library'
  const sourceFilters = isLibrary ? (source as WaterfallLibrarySource).filters : null
  const sourceKey = isLibrary ? JSON.stringify(sourceFilters) : `assets:${(source as WaterfallAssetsSource).assets.length}`

  const [assets, setAssets] = useState<MediaAssetSummary[]>(() => source.kind === 'assets' ? source.assets : [])
  const [total, setTotal] = useState(() => source.kind === 'assets' ? source.assets.length : 0)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(isLibrary)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [marked, setMarked] = useState<Set<string>>(() => new Set())
  const [tempAlbumName, setTempAlbumName] = useState<string | null>(null)
  /** 本次会话的标记目标：null 表示还没决定（默认接着上次），'new' 表示新建。 */
  const [markTarget, setMarkTarget] = useState<Album | 'new' | null>(null)
  const [historyTempAlbum, setHistoryTempAlbum] = useState<Album | null>(null)
  const [historyCount, setHistoryCount] = useState(0)
  const [hintHidden, setHintHidden] = useState(false)
  const [columnWidth, setColumnWidth] = useState(240)
  const [ratingFilter, setRatingFilter] = useState('')
  const [markFilter, setMarkFilter] = useState<MarkFilter>('all')
  const [pendingMarkId, setPendingMarkId] = useState<string | null>(null)
  const tempAlbumRef = useRef<string | null>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const requestIdRef = useRef(0)
  const columnWidthRef = useRef(240)
  const frameRef = useRef<number | null>(null)

  const ratingPatch = useMemo(() => ratingFilterPatch(ratingFilter), [ratingFilter])
  const ratingPatchKey = `${ratingPatch.ratingMin ?? ''}:${ratingPatch.ratingMax ?? ''}`

  useEffect(() => {
    if (!isLibrary || !sourceFilters) return
    const requestId = ++requestIdRef.current
    if (page === 0) setLoading(true)
    window.albumApi.library.search({ ...sourceFilters, ...ratingPatch, limit: PAGE_SIZE, offset: page * PAGE_SIZE })
      .then((result) => {
        if (requestId !== requestIdRef.current) return
        setTotal(result.total)
        setAssets((current) => page === 0
          ? result.items
          : [...current, ...result.items.filter((item) => !current.some((existing) => existing.id === item.id))])
      })
      .catch((error) => {
        if (requestId === requestIdRef.current) props.onToast({ kind: 'error', text: errorMessage(error) })
      })
      .finally(() => {
        if (requestId === requestIdRef.current) setLoading(false)
      })
    // sourceFilters / ratingPatch 通过 sourceKey、ratingPatchKey 参与依赖，避免父组件重建对象导致重复请求。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLibrary, sourceKey, page, ratingPatchKey])

  const visible = useMemo(() => {
    let list = assets
    if (source.kind === 'assets') {
      if (ratingPatch.ratingMin != null) list = list.filter((asset) => asset.rating >= ratingPatch.ratingMin!)
      if (ratingPatch.ratingMax != null) list = list.filter((asset) => asset.rating <= ratingPatch.ratingMax!)
    }
    if (markFilter === 'marked') list = list.filter((asset) => marked.has(asset.id))
    if (markFilter === 'unmarked') list = list.filter((asset) => !marked.has(asset.id))
    return list
  }, [assets, source.kind, ratingPatch, markFilter, marked])

  // 选中项回退到第一张，保证刚进全屏就能直接按 T / Enter 操作。
  const selected = visible.find((asset) => asset.id === selectedId) ?? visible[0] ?? null
  const hasMore = isLibrary && assets.length < total

  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !hasMore || loading) return
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) setPage((current) => current + 1)
    }, { rootMargin: `${LOAD_MORE_MARGIN}px` })
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, loading])

  // Ctrl + 滚轮调整图片大小；用非 passive 监听顺手挡掉 Electron 的整页缩放。
  useEffect(() => {
    const node = bodyRef.current
    if (!node) return
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const direction = event.deltaY > 0 ? -1 : 1
      // 一帧只重排一次，连续滚轮不会卡。
      columnWidthRef.current = Math.max(MIN_COLUMN_WIDTH, Math.min(MAX_COLUMN_WIDTH, columnWidthRef.current + direction * COLUMN_WIDTH_STEP))
      if (frameRef.current != null) return
      frameRef.current = window.requestAnimationFrame(() => {
        frameRef.current = null
        setColumnWidth(columnWidthRef.current)
      })
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      node.removeEventListener('wheel', onWheel)
      if (frameRef.current != null) window.cancelAnimationFrame(frameRef.current)
    }
  }, [])

  // 进入全屏浏览切系统全屏，退出时恢复窗口。
  useEffect(() => {
    void window.albumApi.app.setFullscreen(true).catch(() => undefined)
    return () => { void window.albumApi.app.setFullscreen(false).catch(() => undefined) }
  }, [])

  // 找一下上次的临时相册，有的话在顶部提示可以接着用。
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const albums = await window.albumApi.albums.list()
        const latest = pickLatestTempAlbum(albums)
        if (!latest || cancelled) return
        const assets = await window.albumApi.albums.listAssets(latest.id)
        if (cancelled) return
        setHistoryTempAlbum(latest)
        setHistoryCount(assets.length)
      } catch {
        // 拿不到就当作没有历史临时相册，行为保持原样。
      }
    })()
    return () => { cancelled = true }
  }, [])

  const ensureTempAlbum = useCallback(async (): Promise<{ id: string; name: string }> => {
    if (tempAlbumRef.current) return { id: tempAlbumRef.current, name: tempAlbumName ?? '临时选片' }
    // 会话内没指定时默认接着上次的临时相册用。
    if (markTarget !== 'new' && historyTempAlbum) {
      tempAlbumRef.current = historyTempAlbum.id
      setTempAlbumName(historyTempAlbum.name)
      setMarkTarget(historyTempAlbum)
      return { id: historyTempAlbum.id, name: historyTempAlbum.name }
    }
    const base = `${TEMP_ALBUM_PREFIX}${tempAlbumNameStamp(new Date())}`
    let lastError: unknown = new Error('创建临时相册失败')
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const album = await window.albumApi.albums.create(attempt === 0 ? base : `${base} (${attempt + 1})`)
        tempAlbumRef.current = album.id
        setTempAlbumName(album.name)
        await props.onAlbumsChanged?.()
        return album
      } catch (error) {
        lastError = error
      }
    }
    throw lastError
  }, [historyTempAlbum, markTarget, tempAlbumName])

  const toggleMark = useCallback(async (asset: MediaAssetSummary | null) => {
    if (!asset || pendingMarkId) return
    const wasMarked = marked.has(asset.id)
    setPendingMarkId(asset.id)
    setMarked((current) => {
      const next = new Set(current)
      if (wasMarked) next.delete(asset.id)
      else next.add(asset.id)
      return next
    })
    try {
      const created = !tempAlbumRef.current
      const album = await ensureTempAlbum()
      if (wasMarked) await window.albumApi.albums.removeAsset(album.id, asset.id)
      else await window.albumApi.albums.addAssets(album.id, [asset.id])
      if (!wasMarked) {
        props.onToast({
          kind: 'info',
          text: created
            ? `已创建临时相册「${album.name}」`
            : `继续往「${album.name}」里加`
        })
      }
    } catch (error) {
      setMarked((current) => {
        const next = new Set(current)
        if (wasMarked) next.add(asset.id)
        else next.delete(asset.id)
        return next
      })
      props.onToast({ kind: 'error', text: errorMessage(error) })
    } finally {
      setPendingMarkId(null)
    }
  }, [ensureTempAlbum, markTarget, marked, pendingMarkId, props])

  const step = useCallback((delta: number) => {
    if (visible.length === 0) return
    const index = Math.max(0, visible.findIndex((asset) => asset.id === selectedId))
    const nextIndex = Math.min(visible.length - 1, Math.max(0, index + delta))
    setSelectedId(visible[nextIndex].id)
  }, [selectedId, visible])

  // 灯箱打开时作用域优先级更高，这里的命令不会被触发，不需要额外互斥判断。
  useShortcut({ id: 'waterfall.close', keys: ['escape'], scope: 'waterfall', label: '退出全屏浏览', run: props.onClose })
  useShortcut({ id: 'waterfall.next', keys: ['arrowright', 'arrowdown'], scope: 'waterfall', label: '下一张', run: () => step(1) })
  useShortcut({ id: 'waterfall.previous', keys: ['arrowleft', 'arrowup'], scope: 'waterfall', label: '上一张', run: () => step(-1) })
  useShortcut({ id: 'waterfall.open', keys: ['enter', 'space'], scope: 'waterfall', label: '打开大图', when: () => Boolean(selected), run: () => setLightboxOpen(true) })
  useShortcut({ id: 'waterfall.mark', keys: ['t'], scope: 'waterfall', label: '加入 / 移出临时相册', when: () => Boolean(selected), run: () => void toggleMark(selected) })

  return (
    <div className="waterfall-shell">
      <header className="waterfall-header">
        <div className="waterfall-title">
          <strong>{source.title}</strong>
          <span>
            {marked.size > 0 ? `已标记 ${marked.size} 张 · ` : ''}
            {isLibrary ? `已加载 ${assets.length} / ${total}` : `共 ${total} 张`}
          </span>
        </div>
        <div className="waterfall-tools">
          <select value={ratingFilter} onChange={(event) => { setRatingFilter(event.target.value); setPage(0) }} aria-label="星级筛选">
            {RATING_FILTER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <div className="segmented compact-segmented">
            <button className={markFilter === 'all' ? 'active' : ''} onClick={() => setMarkFilter('all')}>全部</button>
            <button className={markFilter === 'marked' ? 'active' : ''} onClick={() => setMarkFilter('marked')}>已标记</button>
            <button className={markFilter === 'unmarked' ? 'active' : ''} onClick={() => setMarkFilter('unmarked')}>未标记</button>
          </div>
          <button className="button secondary compact" onClick={() => void toggleMark(selected)} disabled={!selected || Boolean(pendingMarkId)}>
            {selected && marked.has(selected.id) ? '移出临时相册' : '加入临时相册'}（T）
          </button>
          <button className="button primary compact" onClick={props.onClose}>退出（Esc）</button>
        </div>
      </header>

      {historyTempAlbum && markTarget === null && !hintHidden && (
        <div className="waterfall-hintbar">
          <span>上次的临时相册<b>「{historyTempAlbum.name}」</b>里有 {historyCount} 张，这次要接着往里加吗？</span>
          <button type="button" className="button secondary compact" onClick={() => {
            setMarkTarget(historyTempAlbum)
            props.onToast({ kind: 'info', text: `继续往「${historyTempAlbum.name}」里加` })
          }}>继续往里加</button>
          <button type="button" className="button secondary compact" onClick={() => setMarkTarget('new')}>新建一个</button>
          <button type="button" className="icon-button" title="忽略" aria-label="忽略" onClick={() => setHintHidden(true)}><IconClose size={14} /></button>
        </div>
      )}

      <div className="waterfall-body" ref={bodyRef}>
        {loading && assets.length === 0
          ? <div className="waterfall-hint">正在读取照片…</div>
          : visible.length === 0
            ? <div className="waterfall-hint">{markFilter === 'marked' ? '还没有标记任何照片，选中后按 T 加入临时相册。' : '没有匹配的照片。'}</div>
            : <div className="waterfall-grid" style={{ columnWidth }}>
              {visible.map((asset) => <WaterfallItem
                key={asset.id}
                asset={asset}
                selected={asset.id === selectedId}
                marked={marked.has(asset.id)}
                pending={pendingMarkId === asset.id}
                onSelect={() => setSelectedId(asset.id)}
                onOpen={() => { setSelectedId(asset.id); setLightboxOpen(true) }}
                onToggleMark={() => void toggleMark(asset)}
              />)}
            </div>}
        {hasMore && <div className="waterfall-sentinel" ref={sentinelRef}><button className="button secondary" disabled={loading} onClick={() => setPage((current) => current + 1)}>{loading ? '正在加载…' : '加载更多'}</button></div>}
      </div>

      {selected && <div className="waterfall-statusbar">
        <span className="waterfall-file">{fileName(selected.primaryPath)}</span>
        <span>{selected.width} × {selected.height}</span>
        <span>{formatCamera(selected)}</span>
        <span>{selected.rating > 0 ? `${ratingStars(selected.rating)} 相机 ${selected.rating} 星` : '未评级'}</span>
        {marked.has(selected.id) && <b className="waterfall-marked-tag">已加入临时相册{tempAlbumName ? `「${tempAlbumName}」` : ''}</b>}
      </div>}

      {lightboxOpen && selected && <Lightbox
        assets={visible}
        index={Math.max(0, visible.findIndex((asset) => asset.id === selected.id))}
        onChangeIndex={(index) => setSelectedId(visible[index]?.id ?? null)}
        onClose={() => setLightboxOpen(false)}
        marked={marked}
        pendingMarkId={pendingMarkId}
        onToggleMark={(asset) => void toggleMark(asset)}
      />}
    </div>
  )
}

/** 只在自身状态变化时重渲染，避免长列表整体重绘造成切换卡顿。 */
const WaterfallItem = memo(function WaterfallItem(props: {
  asset: MediaAssetSummary
  selected: boolean
  marked: boolean
  pending: boolean
  onSelect: () => void
  onOpen: () => void
  onToggleMark: () => void
}) {
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const retryRef = useRef<number | null>(null)
  useEffect(() => {
    setFailed(false)
    setAttempt(0)
    return () => { if (retryRef.current) window.clearTimeout(retryRef.current) }
  }, [props.asset.id])
  const ratio = props.asset.width > 0 && props.asset.height > 0 ? props.asset.width / props.asset.height : 1
  const video = isVideoFormat(props.asset.format)
  const unavailable = props.asset.missing || failed
  // 扫描/生成缩略图的瞬间偶发 404，重试两次再判定不可用，避免图片闪一下消失。
  const retry = () => {
    if (attempt >= 2) {
      setFailed(true)
      return
    }
    retryRef.current = window.setTimeout(() => setAttempt((value) => value + 1), 350 * (attempt + 1))
  }
  const source = `${thumbnailUrl(props.asset.id, 640)}${attempt > 0 ? `&retry=${attempt}` : ''}`
  return (
    <button
      className={`waterfall-item ${props.selected ? 'selected' : ''} ${props.marked ? 'marked' : ''}`}
      onClick={props.onSelect}
      onDoubleClick={props.onOpen}
      title={fileName(props.asset.primaryPath)}
    >
      {unavailable
        ? <div className="waterfall-placeholder" style={{ aspectRatio: ratio }}><span>▧</span><small>来源不可用</small></div>
        : video
          ? <>
            <video className="waterfall-video" src={videoUrl(props.asset.id) + '#t=0.1'} preload="metadata" muted playsInline style={{ aspectRatio: ratio }} onError={retry} />
            <span className="waterfall-play" aria-hidden="true"><IconPlay size={14} /></span>
          </>
          : <img src={source} alt={fileName(props.asset.primaryPath)} loading="lazy" decoding="async" style={{ aspectRatio: ratio }} onLoad={() => setFailed(false)} onError={retry} />}
      {props.asset.rating > 0 && <span className="waterfall-stars" title={`相机内评星 ${props.asset.rating} 星`}>{ratingStars(props.asset.rating)}</span>}
      {props.asset.favorite && <span className="waterfall-favorite" title="已收藏">★</span>}
      {props.marked && <span className="waterfall-mark-badge" title="已加入临时相册">{props.pending ? '…' : '✓'}</span>}
    </button>
  )
}, (prev, next) => prev.asset.id === next.asset.id && prev.selected === next.selected && prev.marked === next.marked && prev.pending === next.pending)

function fileName(path: string | null): string {
  if (!path) return '文件缺失'
  return path.split(/[\\/]/).pop() || path
}

/** 临时相册名：临时选片 10-01 15:30 */
function tempAlbumNameStamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
