/** 支持的视频格式（渲染层用 <video> 直接播放，主进程只读取时长/尺寸并做 Range 传输）。 */
export const VIDEO_FORMATS = new Set(['mp4', 'm4v', 'mov', 'webm'])
export const VIDEO_EXTENSIONS = new Set(['.mp4', '.m4v', '.mov', '.webm'])

export function isVideoFormat(format: string | null | undefined): boolean {
  return VIDEO_FORMATS.has((format ?? '').toLowerCase())
}

export function isVideoExtension(filePath: string): boolean {
  const index = filePath.lastIndexOf('.')
  return index >= 0 && VIDEO_EXTENSIONS.has(filePath.slice(index).toLowerCase())
}
