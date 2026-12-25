import { open } from 'node:fs/promises'

export interface VideoInfo {
  width: number
  height: number
  duration: number
}

interface Box {
  type: string
  start: number
  end: number
  payloadStart: number
}

/** 解析内存里一段 ISO BMFF（MP4/MOV）的顶层 box。 */
function listBoxes(buffer: Buffer, start: number, end: number): Box[] {
  const boxes: Box[] = []
  let offset = start
  while (offset + 8 <= end) {
    let size = buffer.readUInt32BE(offset)
    const type = buffer.toString('latin1', offset + 4, offset + 8)
    let header = 8
    if (size === 1) {
      if (offset + 16 > end) break
      size = Number(buffer.readBigUInt64BE(offset + 8))
      header = 16
    } else if (size === 0) {
      size = end - offset
    }
    if (size < header || offset + size > end) break
    boxes.push({ type, start: offset, end: offset + size, payloadStart: offset + header })
    offset += size
  }
  return boxes
}

function parseMoov(moov: Buffer): VideoInfo | null {
  // 传进来的 moov 包含它自己的 8 字节头，子 box 从第 8 字节开始。
  const boxes = listBoxes(moov, 8, moov.length)
  let duration = 0
  const mvhd = boxes.find((box) => box.type === 'mvhd')
  if (mvhd && mvhd.payloadStart + 24 <= moov.length) {
    const version = moov[mvhd.payloadStart]
    const base = mvhd.payloadStart + 4
    const timescale = moov.readUInt32BE(base + (version === 1 ? 16 : 8))
    const raw = version === 1 ? Number(moov.readBigUInt64BE(base + 20)) : moov.readUInt32BE(base + 12)
    duration = timescale > 0 ? raw / timescale : 0
  }
  let width = 0
  let height = 0
  for (const trak of boxes.filter((box) => box.type === 'trak')) {
    const tkhd = listBoxes(moov, trak.payloadStart, trak.end).find((box) => box.type === 'tkhd')
    if (!tkhd) continue
    // tkhd 的最后 8 个字节是 16.16 定点数的轨道宽高，取第一个有尺寸的轨道（视频轨）。
    const w = moov.readUInt32BE(tkhd.end - 8) / 65536
    const h = moov.readUInt32BE(tkhd.end - 4) / 65536
    if (w > 0 && h > 0) {
      width = Math.round(w)
      height = Math.round(h)
      break
    }
  }
  if (!width || !height) return null
  return { width, height, duration }
}

/**
 * 读 MP4/MOV/M4V 的宽高和时长：沿顶层 box 直接跳到 moov，不读 mdat 里的视频数据。
 * WebM 等其它容器返回 null，界面按 16:9 兜底占位。
 */
export async function readVideoInfo(filePath: string): Promise<VideoInfo | null> {
  const handle = await open(filePath, 'r')
  try {
    const { size: fileSize } = await handle.stat()
    let offset = 0
    while (offset + 8 <= fileSize) {
      const header = Buffer.alloc(16)
      const { bytesRead } = await handle.read(header, 0, 16, offset)
      if (bytesRead < 8) break
      let size = header.readUInt32BE(0)
      const type = header.toString('latin1', 4, 8)
      let headerSize = 8
      if (size === 1) {
        if (bytesRead < 16) break
        size = Number(header.readBigUInt64BE(8))
        headerSize = 16
      } else if (size === 0) {
        size = fileSize - offset
      }
      if (size < headerSize || offset + size > fileSize) break
      if (type === 'moov') {
        const moov = Buffer.alloc(size)
        await handle.read(moov, 0, size, offset)
        return parseMoov(moov)
      }
      offset += size
    }
    return null
  } catch {
    return null
  } finally {
    await handle.close()
  }
}
