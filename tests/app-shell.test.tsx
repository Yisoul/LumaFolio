/** @vitest-environment jsdom */
import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MediaAssetSummary } from '../src/shared/types'
import AppRaw from '../src/renderer/src/App'
import { ShortcutProvider } from '../src/renderer/src/shortcuts'

/** 应用依赖快捷键注册表，测试里统一套一层 Provider。 */
function App() {
  return <ShortcutProvider><AppRaw /></ShortcutProvider>
}

function libraryAsset(index: number): MediaAssetSummary {
  return {
    id: `asset-${index}`,
    contentHash: `hash-${index}`,
    width: 1200,
    height: 800,
    format: 'jpeg',
    capturedAt: '2026-01-01T10:00:00.000Z',
    cameraMake: 'Fujifilm',
    cameraModel: 'X-T5',
    lens: 'XF 35mm F1.4',
    focalLength: 35,
    aperture: 1.4,
    shutterSpeed: '1/250',
    iso: 200,
    orientation: 'landscape',
    rating: 3,
    favorite: false,
    missing: false,
    primaryPath: `C:\\photos\\shot-${index}.jpg`,
    primaryRootId: 'root-1',
    primaryDirectoryPath: 'C:\\photos',
    locationCount: 1
  }
}

function stubApi(theme: 'dark' | 'light', assets: MediaAssetSummary[] = [], roots: unknown[] = [], folders: unknown[] = []) {
  const api = {
    app: {
      getStats: vi.fn(async () => ({ assets: 12, duplicateGroups: 1, missing: 0, roots: 1 })),
      getSettings: vi.fn(async () => ({ thumbnailCacheLimitGb: 10, autoWatch: true, theme, uiScale: 1, thumbnailSize: 200 })),
      saveSettings: vi.fn(async (settings: unknown) => settings),
      chooseFolders: vi.fn(async () => []),
      chooseExportDirectory: vi.fn(async () => null),
      choosePhotoDirectory: vi.fn(async () => null),
      scanAll: vi.fn(async () => undefined),
      backupNow: vi.fn(async () => 'C:\\backup.sqlite'),
      readClipboardText: vi.fn(async () => ''),
      writeClipboardText: vi.fn(async () => undefined),
      setFullscreen: vi.fn(async () => undefined),
      onFullscreenChange: vi.fn(() => () => undefined),
      onScanProgress: vi.fn(() => () => undefined)
    },
    library: {
      listRoots: vi.fn(async () => roots),
      search: vi.fn(async () => ({ items: assets, total: assets.length })),
      listFolders: vi.fn(async () => folders),
      listDuplicates: vi.fn(async () => []),
      getRootImpact: vi.fn(async () => ({ assetCount: 0, locationCount: 0 })),
      getFolderImpact: vi.fn(async () => ({ assetCount: 0, locationCount: 0 })),
      addRoots: vi.fn(async () => []),
      removeRoot: vi.fn(async () => ({ mode: 'library', affectedAssets: 1, removedLocations: 1, removedAssets: 0, removedAlbumItems: 0, removedLayers: 0 })),
      removeFolder: vi.fn(async () => ({ mode: 'library', affectedAssets: 1, removedLocations: 1, removedAssets: 0, removedAlbumItems: 0, removedLayers: 0 })),
      setRootEnabled: vi.fn(),
      scanRoot: vi.fn(),
      get: vi.fn(),
      listLocations: vi.fn(async () => []),
      setPreferredLocation: vi.fn(),
      setFavorite: vi.fn(),
      ignoreAsset: vi.fn(),
      deleteOriginal: vi.fn(),
      showInFolder: vi.fn()
    },
    albums: {
      list: vi.fn(async () => []),
      create: vi.fn(),
      rename: vi.fn(async (albumId: string, name: string) => ({ id: albumId, name, coverAssetId: null, createdAt: 0, updatedAt: 0 })),
      remove: vi.fn(),
      listAssets: vi.fn(async () => []),
      addAssets: vi.fn(),
      removeAsset: vi.fn(),
      reorder: vi.fn(),
      setCover: vi.fn(),
      moveAssets: vi.fn(async () => 1),
      exportPhotos: vi.fn(async () => ({ exported: 1, failed: 0, skipped: 0 }))
    },
    works: {
      list: vi.fn(async () => []),
      listCovers: vi.fn(async () => []),
      create: vi.fn(async (request: { name: string }) => ({ work: { id: 'work-1', albumId: 'album-1', name: request.name, outputMode: 'pages', canvasWidth: 1080, canvasHeight: 1440, background: '#ffffff', createdAt: 0, updatedAt: 0 }, pages: [] })),
      get: vi.fn(async () => ({ work: { id: 'work-1', albumId: 'album-1', name: '作品', outputMode: 'pages', canvasWidth: 1080, canvasHeight: 1440, background: '#ffffff', createdAt: 0, updatedAt: 0 }, pages: [] }))
    },
    fonts: { list: vi.fn(async () => []) },
    templates: { list: vi.fn(async () => []), save: vi.fn() },
    exporter: { run: vi.fn() }
  }
  vi.stubGlobal('albumApi', api)
  return api
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.theme
})

describe('App shell', () => {
  it('renders the Eagle shell and applies the saved theme', async () => {
    stubApi('light')
    const { container } = render(<App />)

    expect(screen.getByText('光影册')).toBeTruthy()
    expect(container.querySelector('.sidebar')).not.toBeNull()
    expect(container.querySelector('.nav-button.active')?.textContent).toContain('图库')

    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'))
    await waitFor(() => expect(screen.getByText('12 张照片')).toBeTruthy())
  })

  it('falls back to the dark theme when settings cannot be read', async () => {
    const api = stubApi('dark')
    api.app.getSettings.mockRejectedValueOnce(new Error('settings unavailable'))

    render(<App />)

    await waitFor(() => expect(screen.getByText('还没有启用的照片来源')).toBeTruthy())
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('opens the fullscreen viewer with the space key after selecting a photo', async () => {
    stubApi('dark', [libraryAsset(1), libraryAsset(2)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    const { container } = render(<App />)

    await waitFor(() => expect(container.querySelectorAll('.tile')).toHaveLength(2))
    fireEvent.click(container.querySelectorAll('.tile-image')[1])
    fireEvent.keyDown(window, { key: ' ' })

    expect(container.querySelector('.lightbox-image')).not.toBeNull()
    expect(container.querySelector('.lightbox-info strong')?.textContent).toBe('shot-2.jpg')

    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(container.querySelector('.lightbox-info strong')?.textContent).toBe('shot-1.jpg')

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(container.querySelector('.lightbox-image')).toBeNull()
  })

  it('switches pages with Ctrl+number and focuses the search box with /', async () => {
    stubApi('dark', [libraryAsset(1)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())

    fireEvent.keyDown(window, { key: '4', ctrlKey: true })
    await waitFor(() => expect(screen.getByText('照片来源目录')).toBeTruthy())

    fireEvent.keyDown(window, { key: '/' })
    await waitFor(() => expect(document.activeElement).toBe(screen.getByPlaceholderText('搜索文件名或文件夹路径')))

    // 普通切回图库不应该再自动聚焦搜索框。
    fireEvent.keyDown(window, { key: '4', ctrlKey: true })
    await waitFor(() => expect(screen.getByText('照片来源目录')).toBeTruthy())
    fireEvent.keyDown(window, { key: '1', ctrlKey: true })
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())
    expect(document.activeElement).not.toBe(screen.getByPlaceholderText('搜索文件名或文件夹路径'))
  })

  it('opens the shortcut help with ? and closes it with Escape', async () => {
    stubApi('dark')
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())

    fireEvent.keyDown(window, { key: '?', shiftKey: true })
    expect(await screen.findByRole('heading', { name: '快捷键' })).toBeTruthy()
    expect(screen.getByText('切换到图库')).toBeTruthy()

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('heading', { name: '快捷键' })).toBeNull())
  })

  it('keeps Delete unbound in the library', async () => {
    const api = stubApi('dark', [libraryAsset(1)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    const { container } = render(<App />)

    await waitFor(() => expect(container.querySelectorAll('.tile')).toHaveLength(1))
    fireEvent.click(container.querySelector('.tile-image')!)
    fireEvent.keyDown(window, { key: 'Delete' })

    expect(api.library.ignoreAsset).not.toHaveBeenCalled()
    expect(api.library.deleteOriginal).not.toHaveBeenCalled()
    expect(container.querySelectorAll('.tile')).toHaveLength(1)
  })

  it('changes the interface scale from the settings page', async () => {
    const api = stubApi('dark')
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())

    fireEvent.keyDown(window, { key: '4', ctrlKey: true })
    await waitFor(() => expect(screen.getByText('界面缩放')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '125%' }))

    await waitFor(() => expect(api.app.saveSettings).toHaveBeenLastCalledWith(expect.objectContaining({ uiScale: 1.25 })))
  })

  it('steps the interface scale with Ctrl shortcuts', async () => {
    const api = stubApi('dark')
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())

    fireEvent.keyDown(window, { key: '=', ctrlKey: true })
    await waitFor(() => expect(api.app.saveSettings).toHaveBeenLastCalledWith(expect.objectContaining({ uiScale: 1.1 })))

    fireEvent.keyDown(window, { key: '-', ctrlKey: true })
    await waitFor(() => expect(api.app.saveSettings).toHaveBeenLastCalledWith(expect.objectContaining({ uiScale: 1 })))

    fireEvent.keyDown(window, { key: '0', ctrlKey: true })
    await waitFor(() => expect(api.app.saveSettings).toHaveBeenLastCalledWith(expect.objectContaining({ uiScale: 1 })))
  })

  it('keeps the interface scale when the theme changes', async () => {
    const api = stubApi('dark')
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())

    fireEvent.keyDown(window, { key: '=', ctrlKey: true })
    await waitFor(() => expect(api.app.saveSettings).toHaveBeenLastCalledWith(expect.objectContaining({ uiScale: 1.1 })))

    fireEvent.keyDown(window, { key: '4', ctrlKey: true })
    await waitFor(() => expect(screen.getByText('外观')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /浅色/ }))

    await waitFor(() => expect(api.app.saveSettings).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'light', uiScale: 1.1 })))
  })

  it('shows the selected photo in the inspector without a rename field', async () => {
    stubApi('dark', [libraryAsset(1)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    const { container } = render(<App />)

    await waitFor(() => expect(container.querySelectorAll('.tile')).toHaveLength(1))
    fireEvent.click(container.querySelector('.tile-image')!)

    await waitFor(() => expect(container.querySelector('.inspector-panel')).not.toBeNull())
    expect(container.querySelector('.inspector-name')?.textContent).toBe('shot-1.jpg')
    // 原图不允许重命名，信息栏里不应该出现输入框。
    expect(container.querySelector('.inspector-panel input')).toBeNull()
  })

  it('highlights active filter chips and clears them', async () => {
    stubApi('dark', [libraryAsset(1)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())

    fireEvent.click(screen.getByRole('button', { name: /星级/ }))
    fireEvent.click(screen.getByRole('button', { name: '≥3 星' }))
    await waitFor(() => expect(container.querySelector('.chip.active')?.textContent).toContain('≥3 星'))

    fireEvent.click(screen.getByRole('button', { name: /清除筛选/ }))
    await waitFor(() => expect(container.querySelector('.chip.active')).toBeNull())
  })

  it('selects a single folder at a time and clears back to all folders', async () => {
    stubApi('dark', [libraryAsset(1)], [
      { id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }
    ])
    const { container } = render(<App />)

    await waitFor(() => expect(container.querySelectorAll('.tree-row').length).toBeGreaterThan(0))
    expect(container.querySelector('.tree-row.all')?.classList.contains('selected')).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'photos' }))
    await waitFor(() => expect(container.querySelector('.tree-row.selected .tree-label')?.textContent).toContain('photos'))
    // 选了子目录之后「全部文件夹」不再处于选中态。
    expect(container.querySelector('.tree-row.all')?.classList.contains('selected')).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: /全部文件夹/ }))
    await waitFor(() => expect(container.querySelector('.tree-row.all')?.classList.contains('selected')).toBe(true))
  })

  it('links the hovered photo to its folder in the tree', async () => {
    stubApi('dark', [libraryAsset(1)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    const { container } = render(<App />)

    await waitFor(() => expect(container.querySelectorAll('.tile')).toHaveLength(1))
    fireEvent.mouseEnter(container.querySelector('.tile')!)
    await waitFor(() => expect(container.querySelector('.tree-row.linked')).not.toBeNull())

    fireEvent.mouseLeave(container.querySelector('.tile')!)
    await waitFor(() => expect(container.querySelector('.tree-row.linked')).toBeNull())
  })

  it('adds more folders to the filter with ctrl+click', async () => {
    stubApi('dark', [libraryAsset(1)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }], [
      { path: 'C:\\photos\\a', name: 'a', assetCount: 2 },
      { path: 'C:\\photos\\b', name: 'b', assetCount: 3 }
    ])
    const { container } = render(<App />)

    await waitFor(() => expect(screen.getByRole('button', { name: 'a' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'a' }))
    await waitFor(() => expect(container.querySelectorAll('.tree-row.selected')).toHaveLength(1))

    fireEvent.click(screen.getByRole('button', { name: 'b' }), { ctrlKey: true })
    await waitFor(() => expect(container.querySelectorAll('.tree-row.selected')).toHaveLength(2))

    // 普通点击会替换掉多选，只剩当前这一个。
    fireEvent.click(screen.getByRole('button', { name: 'a' }))
    await waitFor(() => expect(container.querySelectorAll('.tree-row.selected')).toHaveLength(1))
  })

  it('resizes the folder column by dragging the splitter', async () => {
    const api = stubApi('dark', [libraryAsset(1)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }], [
      { path: 'C:\\photos\\a', name: 'a', assetCount: 2 }
    ])
    const { container } = render(<App />)

    // 第 0 个分隔条是最左侧导航栏，第 1 个才是文件夹栏。
    await waitFor(() => expect(container.querySelectorAll('.splitter').length).toBeGreaterThanOrEqual(2))
    fireEvent.pointerDown(container.querySelectorAll('.splitter')[1], { clientX: 220 })
    fireEvent.pointerMove(window, { clientX: 300 })
    fireEvent.pointerUp(window)

    await waitFor(() => expect(api.app.saveSettings).toHaveBeenLastCalledWith(expect.objectContaining({ treeWidth: 300 })))
  })

  it('resizes the left navigation by dragging its splitter', async () => {
    const api = stubApi('dark')
    const { container } = render(<App />)

    await waitFor(() => expect(container.querySelector('.splitter')).not.toBeNull())
    fireEvent.pointerDown(container.querySelector('.splitter')!, { clientX: 208 })
    fireEvent.pointerMove(window, { clientX: 280 })
    fireEvent.pointerUp(window)

    await waitFor(() => expect(api.app.saveSettings).toHaveBeenLastCalledWith(expect.objectContaining({ navWidth: 280 })))
  })

  it('resizes thumbnails with ctrl + wheel over the grid', async () => {
    const api = stubApi('dark', [libraryAsset(1)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    const { container } = render(<App />)

    await waitFor(() => expect(container.querySelectorAll('.tile').length).toBeGreaterThan(0))
    // jsdom 的 WheelEvent 不一定带 ctrlKey，这里手动构造一个带修饰键的滚轮事件。
    const wheelEvent = new Event('wheel', { bubbles: true, cancelable: true })
    Object.assign(wheelEvent, { ctrlKey: true, deltaY: -100, deltaMode: 0 })
    container.querySelector('.justified-grid')!.dispatchEvent(wheelEvent)

    // 手势期间只做 transform 预览，停下 140ms 后才提交新的缩略图尺寸。
    await waitFor(() => {
      const calls = api.app.saveSettings.mock.calls
      const last = calls[calls.length - 1]?.[0] as { thumbnailSize?: number } | undefined
      expect(last?.thumbnailSize).toBeGreaterThan(200)
      expect(last?.thumbnailSize).toBeLessThanOrEqual(520)
    })
  })

  it('collapses and restores the left navigation', async () => {
    stubApi('dark')
    const { container } = render(<App />)

    await waitFor(() => expect(screen.getByTitle('隐藏导航栏')).toBeTruthy())
    fireEvent.click(screen.getByTitle('隐藏导航栏'))

    await waitFor(() => expect(container.querySelector('.app-shell')?.classList.contains('nav-collapsed')).toBe(true))
    expect(screen.getByTitle('显示导航栏')).toBeTruthy()

    fireEvent.click(screen.getByTitle('显示导航栏'))
    await waitFor(() => expect(container.querySelector('.app-shell')?.classList.contains('nav-collapsed')).toBe(false))
  })

  it('multi selects photos with the tile checkbox', async () => {
    stubApi('dark', [libraryAsset(1), libraryAsset(2), libraryAsset(3)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    const { container } = render(<App />)

    await waitFor(() => expect(container.querySelectorAll('.tile')).toHaveLength(3))
    fireEvent.click(container.querySelectorAll('.tile-image')[0])
    await waitFor(() => expect(container.querySelectorAll('.tile.selected')).toHaveLength(1))

    // 点勾选框是"加入多选"，不会替换掉已有选择。
    fireEvent.click(container.querySelectorAll('.tile-check')[1])
    fireEvent.click(container.querySelectorAll('.tile-check')[2])
    await waitFor(() => expect(container.querySelectorAll('.tile.selected')).toHaveLength(3))

    // 再点一次取消这一张。
    fireEvent.click(container.querySelectorAll('.tile-check')[2])
    await waitFor(() => expect(container.querySelectorAll('.tile.selected')).toHaveLength(2))
  })

  it('keeps captions out of the row height so tiles cannot overlap', async () => {
    stubApi('dark', [libraryAsset(1), libraryAsset(2)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    const { container } = render(<App />)

    await waitFor(() => expect(container.querySelectorAll('.tile')).toHaveLength(2))
    const grid = container.querySelector('.justified-grid') as HTMLElement
    const tiles = Array.from(container.querySelectorAll('.tile')) as HTMLElement[]
    const image = container.querySelector('.tile-image') as HTMLElement
    // 图片按行高排，说明文字绝对定位在图片下方，行与行之间预留了说明文字的高度。
    expect(Number.parseFloat(grid.style.height)).toBeGreaterThan(0)
    expect(image.style.height).not.toBe('')
    expect(tiles.every((tile) => tile.style.top !== '' && tile.style.left !== '')).toBe(true)
    expect(tiles[1].style.left).not.toBe(tiles[0].style.left)
  })

  it('selects a continuous range with shift click', async () => {
    const assets = Array.from({ length: 5 }, (_, index) => libraryAsset(index + 1))
    stubApi('dark', assets, [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelectorAll('.tile')).toHaveLength(5))

    fireEvent.click(container.querySelectorAll('.tile-image')[0])
    fireEvent.click(container.querySelectorAll('.tile-image')[4], { shiftKey: true })
    await waitFor(() => expect(container.querySelectorAll('.tile.selected')).toHaveLength(5))

    // Ctrl 仍然只是切换单张：取消中间那张。
    fireEvent.click(container.querySelectorAll('.tile-image')[2], { ctrlKey: true })
    await waitFor(() => expect(container.querySelectorAll('.tile.selected')).toHaveLength(4))
  })

  it('selects only the clicked photo when shift is pressed without an anchor', async () => {
    stubApi('dark', [libraryAsset(1), libraryAsset(2), libraryAsset(3)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelectorAll('.tile')).toHaveLength(3))

    fireEvent.click(container.querySelectorAll('.tile-image')[1], { shiftKey: true })
    await waitFor(() => expect(container.querySelectorAll('.tile.selected')).toHaveLength(1))
  })

  it('removes several source folders in one go', async () => {
    const roots = [
      { id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 },
      { id: 'root-2', path: 'C:\\photos-two', enabled: true, createdAt: 1 }
    ]
    const api = stubApi('dark', [], roots)
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())

    fireEvent.keyDown(window, { key: '4', ctrlKey: true })
    await waitFor(() => expect(screen.getByText('照片来源目录')).toBeTruthy())
    const checks = container.querySelectorAll('.source-tree-row.root .source-check')
    expect(checks).toHaveLength(2)
    fireEvent.click(checks[0])
    fireEvent.click(checks[1])

    fireEvent.click(screen.getByRole('button', { name: /移除选中（2）/ }))
    await waitFor(() => expect(screen.getByText(/2 个目录/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '确认' }))

    await waitFor(() => expect(api.library.removeRoot).toHaveBeenCalledTimes(2))
    expect(api.library.removeRoot).toHaveBeenCalledWith('root-1', 'library')
    expect(api.library.removeRoot).toHaveBeenCalledWith('root-2', 'library')
  })

  it('removes a subfolder from the folder tree context menu', async () => {
    const roots = [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }]
    const folders = [{ path: 'C:\\photos\\trip', name: 'trip', assetCount: 2 }]
    const api = stubApi('dark', [], roots, folders)
    const { container } = render(<App />)
    const findRow = () => Array.from(container.querySelectorAll('.tree-row')).find((node) => node.getAttribute('data-path') === 'C:\\photos\\trip')
    await waitFor(() => expect(findRow()).toBeTruthy())

    fireEvent.contextMenu(findRow()!)
    fireEvent.click(await screen.findByText('从此处移除…'))
    await waitFor(() => expect(api.library.getFolderImpact).toHaveBeenCalledWith('root-1', 'C:\\photos\\trip'))

    fireEvent.click(screen.getByRole('button', { name: '确认' }))
    await waitFor(() => expect(api.library.removeFolder).toHaveBeenCalledWith('root-1', 'C:\\photos\\trip', 'library'))
  })

  it('exports selected album photos to a folder', async () => {
    const api = stubApi('dark', [], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    api.albums.list.mockResolvedValue([{ id: 'album-1', name: '测试相册', coverAssetId: null, createdAt: 0, updatedAt: 0 }])
    api.albums.listAssets.mockResolvedValue([libraryAsset(1), libraryAsset(2)])
    api.app.choosePhotoDirectory.mockResolvedValue('C:\\out')
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())

    fireEvent.keyDown(window, { key: '3', ctrlKey: true })
    fireEvent.click(await screen.findByText('测试相册'))
    await waitFor(() => expect(container.querySelectorAll('.tile')).toHaveLength(2))
    fireEvent.click(container.querySelectorAll('.tile-image')[0])
    fireEvent.click(await screen.findByRole('button', { name: /导出选中（1）/ }))
    fireEvent.click(screen.getByRole('button', { name: '选择文件夹…' }))
    await waitFor(() => expect(screen.getByDisplayValue('C:\\out')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '开始导出' }))

    await waitFor(() => expect(api.albums.exportPhotos).toHaveBeenCalledWith({ assetIds: ['asset-1'], directory: 'C:\\out', mode: 'original' }))
  })

  it('range-selects photos inside the album picker', async () => {
    const api = stubApi('dark', [libraryAsset(1), libraryAsset(2), libraryAsset(3)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    api.albums.list.mockResolvedValue([{ id: 'album-1', name: '测试相册', coverAssetId: null, createdAt: 0, updatedAt: 0 }])
    api.albums.listAssets.mockResolvedValue([])
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())

    fireEvent.keyDown(window, { key: '3', ctrlKey: true })
    fireEvent.click(await screen.findByText('测试相册'))
    await waitFor(() => expect(screen.getByTitle('选择照片')).toBeTruthy())
    fireEvent.click(screen.getByTitle('选择照片'))
    const picker = await waitFor(() => {
      const node = container.querySelector('.picker-modal')
      if (!node || node.querySelectorAll('.tile').length < 3) throw new Error('picker not ready')
      return node
    })

    fireEvent.click(picker.querySelectorAll('.tile-image')[0])
    fireEvent.click(picker.querySelectorAll('.tile-image')[2], { shiftKey: true })

    await waitFor(() => expect(screen.getByText('已选 3 张')).toBeTruthy())
  })

  it('keeps the library search state when visiting albums and coming back', async () => {
    stubApi('dark', [libraryAsset(1)], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelectorAll('.tile')).toHaveLength(1))
    const search = screen.getByPlaceholderText('搜索文件名或文件夹路径') as HTMLInputElement
    fireEvent.change(search, { target: { value: 'DSC' } })
    fireEvent.keyDown(window, { key: '3', ctrlKey: true })
    await waitFor(() => expect((container.querySelector('.page-slot') as HTMLElement).style.display).toBe('none'))
    fireEvent.keyDown(window, { key: '1', ctrlKey: true })
    await waitFor(() => expect((container.querySelector('.page-slot') as HTMLElement).style.display).toBe(''))
    expect((screen.getByPlaceholderText('搜索文件名或文件夹路径') as HTMLInputElement).value).toBe('DSC')
  })

  it('renames an album from the album card context menu', async () => {
    const api = stubApi('dark')
    api.albums.list.mockResolvedValue([{ id: 'album-1', name: '旧相册', coverAssetId: null, createdAt: 0, updatedAt: 0 }])
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())
    fireEvent.keyDown(window, { key: '3', ctrlKey: true })
    const card = await screen.findByText('旧相册')
    fireEvent.contextMenu(card.closest('.album-card')!)
    fireEvent.click(await screen.findByText('重命名相册'))
    const input = await screen.findByLabelText('相册名称')
    fireEvent.change(input, { target: { value: '新相册' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(api.albums.rename).toHaveBeenCalledWith('album-1', '新相册'))
  })

  it('moves selected photos to another album', async () => {
    const api = stubApi('dark', [], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    api.albums.list.mockResolvedValue([
      { id: 'album-1', name: '相册 A', coverAssetId: null, createdAt: 0, updatedAt: 0 },
      { id: 'album-2', name: '相册 B', coverAssetId: null, createdAt: 0, updatedAt: 0 }
    ])
    api.albums.listAssets.mockResolvedValue([libraryAsset(1), libraryAsset(2)])
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())
    fireEvent.keyDown(window, { key: '3', ctrlKey: true })
    fireEvent.click(await screen.findByText('相册 A'))
    await waitFor(() => expect(container.querySelectorAll('.tile')).toHaveLength(2))
    fireEvent.click(container.querySelectorAll('.tile-image')[0])
    fireEvent.click(await screen.findByRole('button', { name: '移到其他相册…' }))
    fireEvent.click(await screen.findByRole('button', { name: '相册 B' }))
    fireEvent.click(screen.getByRole('button', { name: '移动' }))
    await waitFor(() => expect(api.albums.moveAssets).toHaveBeenCalledWith('album-1', 'album-2', ['asset-1']))
  })

  it('compares two selected albums side by side', async () => {
    const api = stubApi('dark')
    api.albums.list.mockResolvedValue([
      { id: 'album-1', name: '相册 A', coverAssetId: null, createdAt: 0, updatedAt: 0 },
      { id: 'album-2', name: '相册 B', coverAssetId: null, createdAt: 0, updatedAt: 0 }
    ])
    api.albums.listAssets.mockImplementation(async (albumId: string) => albumId === 'album-1' ? [libraryAsset(1)] : [libraryAsset(2)])
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())
    fireEvent.keyDown(window, { key: '3', ctrlKey: true })
    await screen.findByText('相册 A')
    const checks = container.querySelectorAll('.album-check')
    fireEvent.click(checks[0])
    fireEvent.click(checks[1])
    fireEvent.click(await screen.findByRole('button', { name: /对比选中（2）/ }))
    await waitFor(() => expect(container.querySelectorAll('.compare-column')).toHaveLength(2))
    expect(container.querySelector('.compare-shell')?.textContent).toContain('相册 B')

    // 把第一列的照片拖到第二列：调用移动接口并立即挪过去。
    const store: Record<string, string> = {}
    const types: string[] = []
    const dataTransfer = {
      types,
      effectAllowed: '',
      dropEffect: '',
      setData(type: string, value: string) { store[type] = value; if (!types.includes(type)) types.push(type) },
      getData(type: string) { return store[type] ?? '' }
    }
    const columns = container.querySelectorAll('.compare-column')
    const tile = columns[0].querySelector('.compare-tile')!
    fireEvent.dragStart(tile, { dataTransfer })
    fireEvent.dragOver(columns[1], { dataTransfer })
    fireEvent.drop(columns[1], { dataTransfer })
    await waitFor(() => expect(api.albums.moveAssets).toHaveBeenCalledWith('album-1', 'album-2', ['asset-1']))
    await waitFor(() => expect(container.querySelectorAll('.compare-column')[1].querySelectorAll('.compare-tile')).toHaveLength(2))
    expect(container.querySelectorAll('.compare-column')[0].querySelectorAll('.compare-tile')).toHaveLength(0)
  })

  it('renders a video element for video assets', async () => {
    stubApi('dark', [{ ...libraryAsset(1), format: 'mp4' }], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelectorAll('.tile')).toHaveLength(1))
    expect(container.querySelector('.tile video')).not.toBeNull()
    expect(container.querySelector('.tile-play')).not.toBeNull()
  })

  it('starts a layout with the selected album photos and the chosen template', async () => {
    const api = stubApi('dark', [], [{ id: 'root-1', path: 'C:\\photos', enabled: true, createdAt: 0 }])
    api.albums.list.mockResolvedValue([{ id: 'album-1', name: '相册 A', coverAssetId: null, createdAt: 0, updatedAt: 0 }])
    api.albums.listAssets.mockResolvedValue([libraryAsset(1), libraryAsset(2), libraryAsset(3)])
    api.templates.list.mockResolvedValue([
      { id: 'grid-four', name: '四宫格', category: 'pages', canvasWidth: 1080, canvasHeight: 1440, background: '#ffffff', layers: [] },
      { id: 'long-strip-3', name: '三图长竖条', category: 'long_image', canvasWidth: 1080, canvasHeight: 4320, background: '#141416', layers: [] }
    ])
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('.browse-toolbar')).not.toBeNull())
    fireEvent.keyDown(window, { key: '3', ctrlKey: true })
    fireEvent.click(await screen.findByText('相册 A'))
    await waitFor(() => expect(container.querySelectorAll('.tile')).toHaveLength(3))
    fireEvent.click(container.querySelectorAll('.tile-image')[0])
    fireEvent.click(container.querySelectorAll('.tile-image')[2], { ctrlKey: true })
    fireEvent.click(await screen.findByRole('button', { name: /开始排版（2 张）/ }))
    expect(await screen.findByText(/将用相册里选中的 2 张照片直接排版/)).toBeTruthy()
    expect(screen.getByText('多页排版模板')).toBeTruthy()
    expect(screen.getByText('长图 / 长竖条模板')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /三图长竖条/ }))
    fireEvent.click(screen.getByRole('button', { name: '创建并进入编辑器' }))
    await waitFor(() => expect(api.works.create).toHaveBeenCalledWith(expect.objectContaining({ templateId: 'long-strip-3', outputMode: 'long_image', assetIds: ['asset-1', 'asset-3'] })))
  })
})
