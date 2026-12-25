import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MediaAssetSummary } from '../../shared/types'
import { computeJustifiedRows, layoutTilePositions, resolveContainerWidth, viewportSignature } from './grid'
import { fileName, ratingStars, thumbnailUrl, videoUrl } from './helpers'
import { IconCheck, IconPlay, IconStar } from './icons'
import { isVideoFormat } from '../../shared/media'

/** 和 .tile-caption 的固定高度保持一致，用来算行间距。 */
const CAPTION_HEIGHT = 24

export type PhotoSelectMode = 'replace' | 'toggle' | 'range'

export interface JustifiedPhotoGridProps {
  photos: MediaAssetSummary[]
  /** 目标行高，来自设置里的缩略图尺寸。 */
  targetHeight: number
  selectedIds: Set<string>
  activeId: string | null
  /** replace = 单选，toggle = Ctrl 切换，range = Shift 范围选择。 */
  onActivate: (asset: MediaAssetSummary, mode: PhotoSelectMode) => void
  onOpen: (asset: MediaAssetSummary) => void
  onContextMenu?: (event: React.MouseEvent, asset: MediaAssetSummary) => void
  /** 鼠标移到某张照片上时回调，用来联动高亮左侧文件夹。 */
  onHover?: (asset: MediaAssetSummary | null) => void
  /** 任何会影响可用宽度的变化（面板开关、栏宽、界面缩放）都要重新量一次。 */
  remeasureKey?: string
  /** Ctrl/⌘ + 滚轮调整缩略图大小；手势期间只做 transform 预览，松手才真正重排。 */
  onSizeChange?: (size: number) => void
  minSize?: number
  maxSize?: number
}

/** 量父级滚动容器的可用宽度：网格自身的宽度会被行宽撑开，不能用它自己当基准。 */
function measureWidth(node: HTMLDivElement): number {
  const host = node.parentElement
  if (!host) return node.clientWidth
  const styles = window.getComputedStyle(host)
  return resolveContainerWidth(host.clientWidth, Number.parseFloat(styles.paddingLeft), Number.parseFloat(styles.paddingRight))
}

export default function JustifiedPhotoGrid(props: JustifiedPhotoGridProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(0)
  const zoomRef = useRef({ factor: 1, frame: 0 })
  /** 缩放提交后把鼠标下那张照片钉在光标的同一位置，避免整屏内容突然跳走。 */
  const pendingScrollRef = useRef<{ id: string; offset: number; cursorY: number } | null>(null)
  const minSize = props.minSize ?? 120
  const maxSize = props.maxSize ?? 360
  // 手势期间父组件可能重渲染，这里用 ref 存最新值，监听只挂一次，避免提交被清理掉。
  const sizeChangeRef = useRef(props.onSizeChange)
  const targetHeightRef = useRef(props.targetHeight)
  sizeChangeRef.current = props.onSizeChange
  targetHeightRef.current = props.targetHeight
  const boundsRef = useRef({ min: minSize, max: maxSize })
  boundsRef.current = { min: minSize, max: maxSize }

  useEffect(() => {
    const node = containerRef.current
    if (!node) return
    const update = () => setContainerWidth(measureWidth(node))
    update()
    // 页面缩放（Electron zoom）不一定触发 ResizeObserver，这里再挂一次 resize。
    window.addEventListener('resize', update)
    window.visualViewport?.addEventListener('resize', update)
    // 改界面缩放时 Electron 连 resize 都不派发，只能自己按视口签名轮询兜底，
    // 否则网格会一直用缩放前的宽度排布，整片照片盖到右侧信息栏上。
    let signature = viewportSignature(window.innerWidth, window.innerHeight, window.devicePixelRatio)
    const watcher = window.setInterval(() => {
      const next = viewportSignature(window.innerWidth, window.innerHeight, window.devicePixelRatio)
      if (next === signature) return
      signature = next
      update()
    }, 250)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(node)
    if (observer && node.parentElement) observer.observe(node.parentElement)
    return () => {
      window.removeEventListener('resize', update)
      window.visualViewport?.removeEventListener('resize', update)
      window.clearInterval(watcher)
      observer?.disconnect()
    }
  }, [props.remeasureKey])

  // 面板开关/栏宽变化后补测一次，避免用旧的容器宽度排出过宽的行。
  useEffect(() => {
    const node = containerRef.current
    if (!node) return
    const frame = window.requestAnimationFrame(() => setContainerWidth(measureWidth(node)))
    return () => window.cancelAnimationFrame(frame)
  }, [props.remeasureKey, props.photos.length])

  const assetById = useMemo(() => new Map(props.photos.map((photo) => [photo.id, photo])), [props.photos])
  const layout = useMemo(() => computeJustifiedRows(
    props.photos.map((photo) => ({ id: photo.id, width: photo.width, height: photo.height })),
    { containerWidth: containerWidth || 960, targetHeight: props.targetHeight, gap: 6 }
  ), [containerWidth, props.photos, props.targetHeight])
  const positions = useMemo(() => layoutTilePositions(layout.rows, 6, CAPTION_HEIGHT), [layout])

  // 缩放落定后把锚点照片放回原来的视口位置，滚动位置不会再漂。
  useLayoutEffect(() => {
    const pending = pendingScrollRef.current
    if (!pending) return
    pendingScrollRef.current = null
    const node = containerRef.current
    const host = node?.parentElement
    if (!node || !host) return
    const anchor = Array.from(node.children).find((child) => (child as HTMLElement).dataset.assetId === pending.id) as HTMLElement | undefined
    if (!anchor) return
    const offset = anchor.getBoundingClientRect().top - pending.cursorY
    const delta = offset - pending.offset
    if (Math.abs(delta) >= 1) host.scrollTop += delta
  }, [positions.height])

  useEffect(() => {
    const node = gridRef.current
    if (!node) return

    const onWheel = (event: WheelEvent) => {
      if (!sizeChangeRef.current) return
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const factor = event.deltaY > 0 ? 0.92 : 1.08
      zoomRef.current.factor *= factor
      if (zoomRef.current.frame) return
      // 一帧只重排一次：直接按新尺寸排，不再用 transform 预览，滚动位置不会跟着缩放漂移。
      zoomRef.current.frame = window.requestAnimationFrame(() => {
        zoomRef.current.frame = 0
        const { min, max } = boundsRef.current
        const current = targetHeightRef.current
        const next = Math.max(min, Math.min(max, Math.round(current * zoomRef.current.factor)))
        zoomRef.current.factor = 1
        if (next === current) return
        const host = node.parentElement
        if (host) {
          const hostTop = host.getBoundingClientRect().top
          const children = Array.from(node.children) as HTMLElement[]
          // 优先钉住鼠标下面那张图；鼠标落在空白处时退回第一张可见照片。
          const underCursor = children.find((child) => {
            const rect = child.getBoundingClientRect()
            return rect.top <= event.clientY && rect.bottom >= event.clientY
          })
          const anchor = underCursor ?? children.find((child) => child.getBoundingClientRect().bottom > hostTop + 8)
          const cursorY = underCursor ? event.clientY : hostTop
          if (anchor?.dataset.assetId) {
            pendingScrollRef.current = {
              id: anchor.dataset.assetId,
              offset: anchor.getBoundingClientRect().top - cursorY,
              cursorY
            }
          }
        }
        sizeChangeRef.current?.(next)
      })
    }

    // 挂在滚动容器上，鼠标落在图片区任何位置（包括行末空白）都能缩放。
    const target = node.parentElement ?? node
    target.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      target.removeEventListener('wheel', onWheel)
      if (zoomRef.current.frame) window.cancelAnimationFrame(zoomRef.current.frame)
      zoomRef.current.frame = 0
      zoomRef.current.factor = 1
    }
  }, [])

  return (
    <div className="justified-grid" ref={(node) => { containerRef.current = node; gridRef.current = node }} style={{ height: positions.height }}>
      {positions.tiles.map((tile) => {
        const asset = assetById.get(tile.id)
        if (!asset) return null
        return (
          <PhotoTile
            key={asset.id}
            asset={asset}
            left={tile.left}
            top={tile.top}
            width={tile.width}
            height={tile.height}
            selected={props.selectedIds.has(asset.id)}
            active={props.activeId === asset.id}
            onActivate={props.onActivate}
            onOpen={props.onOpen}
            onContextMenu={props.onContextMenu}
            onHover={props.onHover}
          />
        )
      })}
    </div>
  )
}

function PhotoTile(props: {
  asset: MediaAssetSummary
  left: number
  top: number
  width: number
  height: number
  selected: boolean
  active: boolean
  onActivate: (asset: MediaAssetSummary, mode: PhotoSelectMode) => void
  onOpen: (asset: MediaAssetSummary) => void
  onContextMenu?: (event: React.MouseEvent, asset: MediaAssetSummary) => void
  onHover?: (asset: MediaAssetSummary | null) => void
}) {
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [props.asset.id])

  const unavailable = props.asset.missing || failed
  const video = isVideoFormat(props.asset.format)
  return (
    <figure
      className={`tile ${props.selected ? 'selected' : ''} ${props.active ? 'active' : ''}`}
      data-asset-id={props.asset.id}
      style={{ left: `${props.left}px`, top: `${props.top}px`, width: `${props.width}px`, height: `${props.height}px` }}
      onMouseEnter={() => props.onHover?.(props.asset)}
      onMouseLeave={() => props.onHover?.(null)}
    >
      <button
        type="button"
        className="tile-image"
        style={{ height: `${props.height}px` }}
        onClick={(event) => props.onActivate(props.asset, event.shiftKey ? 'range' : event.ctrlKey || event.metaKey ? 'toggle' : 'replace')}
        onDoubleClick={() => props.onOpen(props.asset)}
        onContextMenu={(event) => { if (props.onContextMenu) { event.preventDefault(); props.onContextMenu(event, props.asset) } }}
        title={fileName(props.asset.primaryPath)}
      >
        {unavailable
          ? <span className="tile-placeholder">{video ? '视频不可用' : '原图不可用'}</span>
          : video
            ? <>
              <video className="tile-video" src={videoUrl(props.asset.id) + '#t=0.1'} preload="metadata" muted playsInline aria-label={fileName(props.asset.primaryPath)} onError={() => setFailed(true)} />
              <span className="tile-play" aria-hidden="true"><IconPlay size={14} /></span>
            </>
            : <img
              src={thumbnailUrl(props.asset.id, 480)}
              alt={fileName(props.asset.primaryPath)}
              loading="lazy"
              decoding="async"
              onError={() => setFailed(true)}
            />}
        {props.asset.favorite && <span className="tile-favorite" title="已收藏"><IconStar size={14} filled /></span>}
        {props.asset.locationCount > 1 && <span className="tile-badge">{props.asset.locationCount} 份副本</span>}
      </button>
      <button
        type="button"
        className="tile-check"
        title="加入多选（也可按 Ctrl / Shift 点击图片）"
        aria-label={props.selected ? '取消选择' : '加入多选'}
        onClick={(event) => { event.stopPropagation(); props.onActivate(props.asset, 'toggle') }}
      >
        {props.selected ? <IconCheck size={12} /> : null}
      </button>
      <figcaption className="tile-caption">
        <span className="tile-name">{fileName(props.asset.primaryPath)}</span>
        {props.asset.rating > 0 && <span className="tile-stars" title={`相机内评星 ${props.asset.rating} 星`}>{ratingStars(props.asset.rating)}</span>}
      </figcaption>
    </figure>
  )
}
