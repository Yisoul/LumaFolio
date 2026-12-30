import type {
  Album, AppSettings, CustomFont, DuplicateGroup, ExportOptions, FolderSummary, ExportResult, Layer, MediaAssetSummary,
  ExportPhotosRequest, ExportPhotosResult, FolderImpact, ImageFit, LayerOrderAction, MediaLocation, OutputMode, Page,
  ScanProgress, SearchFilters, SourceRemovalMode, SourceRemovalResult, SourceRoot, SourceRootImpact, TemplateDefinition, Work, WorkDocument
} from './types'

export interface AppStats {
  assets: number
  duplicateGroups: number
  missing: number
  roots: number
}

export interface ImageLayerRequest {
  assetId: string | null
  x: number
  y: number
  width: number
  height: number
  rotation: number
  zIndex: number
  fit: ImageFit
  radius: number
}

export interface TextLayerRequest {
  x: number
  y: number
  width: number
  height: number
  rotation: number
  zIndex: number
  text: string
  fontSize: number
  color: string
  fontFamily: string
  fontWeight: string
  align: 'left' | 'center' | 'right'
  letterSpacing?: number
  lineHeight?: number
}

export interface CreateWorkRequest {
  albumId: string
  name: string
  outputMode: OutputMode
  templateId?: string
  /** 只用这些照片（按相册内顺序）填进模板；不传则用整个相册。 */
  assetIds?: string[]
  canvasWidth?: number
  canvasHeight?: number
  background?: string
}

export interface AlbumStudioApi {
  app: {
    getStats(): Promise<AppStats>
    getSettings(): Promise<AppSettings>
    saveSettings(settings: AppSettings): Promise<AppSettings>
    chooseFolders(): Promise<string[]>
    chooseExportDirectory(): Promise<string | null>
    /** 选择照片导出（复制 / 转 JPEG）的目标文件夹。 */
    choosePhotoDirectory(): Promise<string | null>
    scanAll(): Promise<void>
    backupNow(): Promise<string>
    readClipboardText(): Promise<string>
    writeClipboardText(text: string): Promise<void>
    setFullscreen(enabled: boolean): Promise<void>
    onFullscreenChange(callback: (enabled: boolean) => void): () => void
    onScanProgress(callback: (progress: ScanProgress) => void): () => void
  }
  library: {
    listRoots(): Promise<SourceRoot[]>
    addRoots(paths: string[]): Promise<SourceRoot[]>
    removeRoot(rootId: string, mode: SourceRemovalMode): Promise<SourceRemovalResult>
    /** 移除来源目录下的某个子目录（含更深层），磁盘原图不动。 */
    removeFolder(rootId: string, folderPath: string, mode: SourceRemovalMode): Promise<SourceRemovalResult>
    getFolderImpact(rootId: string, folderPath: string): Promise<FolderImpact>
    setRootEnabled(rootId: string, enabled: boolean): Promise<SourceRoot>
    getRootImpact(rootId: string): Promise<SourceRootImpact>
    scanRoot(rootId: string): Promise<{ discovered: number; indexed: number; errors: string[] }>
    search(filters: SearchFilters): Promise<{ items: MediaAssetSummary[]; total: number }>
    get(assetId: string): Promise<MediaAssetSummary | null>
    listDuplicates(): Promise<DuplicateGroup[]>
    listFolders(): Promise<FolderSummary[]>
    listLocations(assetId: string): Promise<MediaLocation[]>
    setPreferredLocation(assetId: string, locationId: string): Promise<void>
    setFavorite(assetId: string, favorite: boolean): Promise<void>
    ignoreAsset(assetId: string): Promise<void>
    deleteOriginal(locationId: string): Promise<void>
    showInFolder(locationId: string): Promise<void>
  }
  albums: {
    list(): Promise<Album[]>
    create(name: string): Promise<Album>
    rename(albumId: string, name: string): Promise<Album>
    remove(albumId: string): Promise<void>
    listAssets(albumId: string): Promise<MediaAssetSummary[]>
    addAssets(albumId: string, assetIds: string[]): Promise<void>
    removeAsset(albumId: string, assetId: string): Promise<void>
    /** 把照片从 sourceAlbumId 移到 targetAlbumId，返回实际移动张数。 */
    moveAssets(sourceAlbumId: string, targetAlbumId: string, assetIds: string[]): Promise<number>
    reorder(albumId: string, assetIds: string[]): Promise<void>
    setCover(albumId: string, assetId: string): Promise<void>
    /** 把选中的照片复制或转成 JPEG 导出到指定文件夹。 */
    exportPhotos(request: ExportPhotosRequest): Promise<ExportPhotosResult>
  }
  works: {
    list(albumId: string): Promise<Work[]>
    listCovers(albumId: string): Promise<Array<{ workId: string; assetId: string | null }>>
    create(request: CreateWorkRequest): Promise<WorkDocument>
    get(workId: string): Promise<WorkDocument>
    update(workId: string, changes: Partial<Pick<Work, 'name' | 'outputMode' | 'canvasWidth' | 'canvasHeight' | 'background'>>): Promise<Work>
    remove(workId: string): Promise<void>
    createPage(workId: string, position: number, background: string): Promise<Page>
    updatePage(pageId: string, changes: Pick<Page, 'background'>): Promise<void>
    deletePage(pageId: string): Promise<void>
    createImageLayer(pageId: string, input: ImageLayerRequest): Promise<Layer>
    createTextLayer(pageId: string, input: TextLayerRequest): Promise<Layer>
    updateLayer(layerId: string, changes: Record<string, unknown>): Promise<void>
    reorderLayers(pageId: string, layerIds: string[], action: LayerOrderAction): Promise<Layer[]>
    replaceImageLayerAsset(layerId: string, assetId: string): Promise<void>
    updateTextLayer(layerId: string, text: string, style: Record<string, unknown>): Promise<void>
    deleteLayer(layerId: string): Promise<void>
  }
  fonts: {
    list(): Promise<CustomFont[]>
    import(): Promise<CustomFont[]>
    remove(id: string): Promise<void>
  }
  templates: {
    list(): Promise<TemplateDefinition[]>
    save(name: string, payload: TemplateDefinition): Promise<string>
  }
  exporter: {
    run(workId: string, options: ExportOptions): Promise<ExportResult>
  }
}
