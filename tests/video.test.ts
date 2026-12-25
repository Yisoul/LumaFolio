import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readVideoInfo } from '../src/main/video'

function box(type: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8)
  header.writeUInt32BE(8 + payload.length, 0)
  header.write(type, 4, 4, 'latin1')
  return Buffer.concat([header, payload])
}

/** 造一个最小可解析的 MP4：ftyp + mdat + moov（mvhd + trak/tkhd）。 */
export function fakeMp4(width: number, height: number): Buffer {
  const mvhd = Buffer.alloc(100)
  mvhd[0] = 0
  mvhd.writeUInt32BE(1000, 12)
  mvhd.writeUInt32BE(5000, 16)
  const tkhd = Buffer.alloc(84)
  tkhd[0] = 0
  tkhd.writeUInt32BE(width * 65536, 76)
  tkhd.writeUInt32BE(height * 65536, 80)
  const moov = box('moov', Buffer.concat([box('mvhd', mvhd), box('trak', box('tkhd', tkhd))]))
  return Buffer.concat([box('ftyp', Buffer.from('isom', 'latin1')), box('mdat', Buffer.alloc(64)), moov])
}

describe('readVideoInfo', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'luma-video-'))
  })

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true })
  })

  it('reads width, height and duration from the moov box', async () => {
    const file = join(directory, 'clip.mp4')
    await writeFile(file, fakeMp4(1920, 1080))

    expect(await readVideoInfo(file)).toEqual({ width: 1920, height: 1080, duration: 5 })
  })

  it('returns null for files that are not MP4/MOV', async () => {
    const file = join(directory, 'bad.mp4')
    await writeFile(file, Buffer.alloc(128, 7))

    expect(await readVideoInfo(file)).toBeNull()
  })
})
