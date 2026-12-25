import { app, BrowserWindow, Menu, net, protocol } from 'electron'
import { appendFileSync, createReadStream, existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { LEGACY_APP_FOLDER, migrateLegacyAppData } from './app-data'
import { BackupService } from './backup'
import { AppDatabase } from './database'
import { WorkExporter } from './exporter'
import { FontService } from './fonts'
import { registerIpcHandlers, seedTemplates } from './ipc'
import { LibraryScanner } from './scanner'
import { SettingsService } from './settings'
import { ThumbnailService } from './thumbnails'

protocol.registerSchemesAsPrivileged([
  { scheme: 'album-media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  { scheme: 'album-font', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
])

let mainWindow: BrowserWindow | null = null
let database: AppDatabase | null = null
let scanner: LibraryScanner | null = null
let removeIpcHandlers: (() => void) | null = null
/** 当前界面缩放比例，新建窗口（例如 macOS 激活）时沿用它。 */
let currentUiScale = 1
let windowBackground = '#141416'

/** 启动日志；排查"进程起来了但没有窗口"这类问题时全靠它。 */
function logStartup(message: string): void {
  const line = `${new Date().toISOString()} [${process.pid}] ${message}\n`
  console.log(message)
  try {
    appendFileSync(join(app.getPath('userData'), 'startup.log'), line, 'utf8')
  } catch {
    // 日志写不进去不影响启动。
  }
}

function applyZoom(window: BrowserWindow | null, scale: number): void {
  if (!window || window.isDestroyed()) return
  window.webContents.setZoomFactor(scale)
}

function migrateLegacyAppDataSafe(): void {
  try {
    const migrated = migrateLegacyAppData(
      join(app.getPath('appData'), LEGACY_APP_FOLDER),
      app.getPath('userData')
    )
    if (migrated) console.log('已把旧版相册工作台的数据库、设置和字体迁移到新目录')
  } catch (error) {
    console.error('迁移旧版应用数据失败，将从新目录重新建立索引', error)
  }
}

function createWindow(): BrowserWindow {
  // 开发模式下窗口图标来自仓库里的 build/icon.png；打包后由 exe 资源里的图标决定。
  const devIcon = join(__dirname, '../../build/icon.png')
  const window = new BrowserWindow({
    width: 1500,
    height: 940,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    backgroundColor: windowBackground,
    title: '光影册 LumaFolio',
    ...(existsSync(devIcon) ? { icon: devIcon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  // 导航前先设一次，并在加载完成后补一次：缩放比例是按来源记录的，
  // 页面加载后需要重新应用才能保证首帧就是目标比例。
  applyZoom(window, currentUiScale)
  window.webContents.on('did-finish-load', () => {
    applyZoom(window, currentUiScale)
    logStartup('did-finish-load')
    // 极少数环境里 ready-to-show 不触发，这里补一次，保证窗口一定会露出来。
    if (!window.isVisible()) window.show()
  })
  window.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    logStartup(`did-fail-load ${errorCode} ${errorDescription} ${validatedURL}`)
  })
  window.webContents.on('render-process-gone', (_event, details) => {
    logStartup(`render-process-gone ${details.reason} exitCode=${details.exitCode}`)
  })
  app.on('child-process-gone', (_event, details) => {
    logStartup(`child-process-gone ${details.type} ${details.reason} exitCode=${details.exitCode}`)
  })

  const headless = process.env.LUMA_FOLIO_HEADLESS === '1' || process.env.ALBUM_STUDIO_HEADLESS === '1'
  window.once('ready-to-show', () => {
    logStartup('ready-to-show')
    if (!headless) window.show()
  })
  if (!headless) {
    // 兜底：ready-to-show 在两秒内没来也把窗口显示出来，避免"进程活着但看不到界面"。
    setTimeout(() => {
      if (window.isDestroyed() || window.isVisible()) return
      logStartup('fallback show after timeout')
      window.show()
    }, 2000)
  }
  window.on('show', () => logStartup('window shown'))
  window.on('unresponsive', () => logStartup('window unresponsive'))
  const notifyFullscreen = (enabled: boolean) => {
    logStartup(`fullscreen ${enabled}`)
    if (!window.isDestroyed()) window.webContents.send('app:fullscreen-changed', enabled)
  }
  window.on('enter-full-screen', () => notifyFullscreen(true))
  window.on('leave-full-screen', () => notifyFullscreen(false))
  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null
  })

  logStartup('window created')
  if (process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return window
}

async function initialize(): Promise<void> {
  logStartup('initialize start')
  migrateLegacyAppDataSafe()
  const userData = app.getPath('userData')
  const databasePath = join(userData, 'library.sqlite')
  const thumbnailDirectory = join(userData, 'thumbnails')
  const fontDirectory = join(userData, 'fonts')
  const backupDirectory = join(userData, 'backups')

  database = new AppDatabase(databasePath)
  database.migrate()
  seedTemplates(database)
  logStartup(`database ready at ${databasePath}`)

  const backups = new BackupService(database, databasePath, backupDirectory, 7)
  const settings = new SettingsService(join(userData, 'settings.json'))
  const thumbnails = new ThumbnailService(database, thumbnailDirectory)
  const fonts = new FontService(fontDirectory, join(fontDirectory, 'fonts.json'))
  scanner = new LibraryScanner(database)
  const exporter = new WorkExporter(database, fonts)

  protocol.handle('album-font', async (request) => {
    try {
      const url = new URL(request.url)
      const id = decodeURIComponent(url.hostname || url.pathname.replace(/^\/+/, ''))
      const filePath = await fonts.getPath(id)
      if (!filePath) return new Response('Font not found', { status: 404 })
      const response = await net.fetch(pathToFileURL(filePath).toString())
      return new Response(await response.arrayBuffer(), { headers: { 'content-type': await fonts.mimeType(id) } })
    } catch {
      return new Response('Font not found', { status: 404 })
    }
  })

  protocol.handle('album-media', async (request) => {
    try {
      const url = new URL(request.url)
      const assetId = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
      if (url.hostname === 'video') {
        const location = database?.getPreferredLocation(assetId)
        if (!location) return new Response('Video not found', { status: 404 })
        return streamVideo(location.absolutePath, request)
      }
      const size = Math.max(64, Math.min(4096, Number(url.searchParams.get('size') ?? 320)))
      const filePath = url.hostname === 'thumbnail'
        ? await thumbnails.getThumbnail(assetId, size)
        : await thumbnails.getPreview(assetId, size)
      return net.fetch(pathToFileURL(filePath).toString())
    } catch {
      return new Response('Image not found', { status: 404 })
    }
  })

  currentUiScale = (await settings.get()).uiScale
  windowBackground = (await settings.get()).theme === 'light' ? '#f5f5f6' : '#141416'
  logStartup(`uiScale=${currentUiScale}`)
  mainWindow = createWindow()
  removeIpcHandlers = registerIpcHandlers({
    db: database,
    scanner,
    exporter,
    backups,
    settings,
    thumbnails,
    fonts,
    getWindow: () => mainWindow,
    setUiScale: (value: number) => {
      currentUiScale = value
      applyZoom(mainWindow, value)
    }
  })

  void backups.createBackup().catch(() => undefined)
  void settings.get().then((value) => thumbnails.enforceCacheLimit(value.thumbnailCacheLimitGb * 1024 * 1024 * 1024)).catch(() => undefined)
  void (async () => {
    const currentSettings = await settings.get()
    const roots = database?.listSourceRoots() ?? []
    await scanner?.scanAll(roots, (progress) => {
      mainWindow?.webContents.send('app:scan-progress', progress)
    })
    if (currentSettings.autoWatch) {
      for (const root of roots) scanner?.watchRoot(root)
    }
  })().catch((error) => {
    console.error('初始化图库失败', error)
  })
}

process.on('uncaughtException', (error) => {
  logStartup(`uncaughtException ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
})

// 只允许一个实例：重复双击时把已有窗口拉到前面，而不是再起一堆看不到界面的进程。
const hasSingleInstanceLock = app.requestSingleInstanceLock()
if (!hasSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    logStartup('second-instance')
    if (!mainWindow || mainWindow.isDestroyed()) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })
}

app.whenReady().then(async () => {
  logStartup('app ready')
  Menu.setApplicationMenu(null)
  app.setAppUserModelId('com.lumafolio.desktop')
  await initialize()
  logStartup('initialize done')
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow()
  })
}).catch((error) => {
  logStartup(`initialize failed ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
  app.quit()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  removeIpcHandlers?.()
  void scanner?.close()
  database?.close()
  database = null
})

/** 给 <video> 做 Range 传输：拖动进度条需要 206 + Content-Range。 */
async function streamVideo(filePath: string, request: Request): Promise<Response> {
  const info = await stat(filePath)
  const size = info.size
  const type = filePath.toLowerCase().endsWith('.webm') ? 'video/webm' : 'video/mp4'
  const range = request.headers.get('range')
  if (!range) {
    return new Response(Readable.toWeb(createReadStream(filePath)) as ReadableStream, {
      status: 200,
      headers: { 'content-type': type, 'content-length': String(size), 'accept-ranges': 'bytes' }
    })
  }
  const match = /bytes=(\d*)-(\d*)/.exec(range)
  let start = match?.[1] ? Number(match[1]) : 0
  let end = match?.[2] ? Number(match[2]) : size - 1
  if (!Number.isFinite(start) || start < 0) start = 0
  if (!Number.isFinite(end) || end >= size) end = size - 1
  if (start > end) return new Response(null, { status: 416, headers: { 'content-range': 'bytes */' + size } })
  return new Response(Readable.toWeb(createReadStream(filePath, { start, end })) as ReadableStream, {
    status: 206,
    headers: {
      'content-type': type,
      'content-length': String(end - start + 1),
      'content-range': 'bytes ' + start + '-' + end + '/' + size,
      'accept-ranges': 'bytes'
    }
  })
}
