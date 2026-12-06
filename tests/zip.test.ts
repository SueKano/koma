import { describe, expect, it } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { buildZip, readEntryBlob, readZipEntries, ZipError } from '../src/services/zip'
import { naturalCompare, openCbz, titleFromFileName } from '../src/services/cbz'
import { clampPage } from '../src/db/types'

const blobOf = (u8: Uint8Array) => new Blob([u8 as Uint8Array<ArrayBuffer>])
const text = async (b: Blob) => new TextDecoder().decode(await b.arrayBuffer())

describe('zip', () => {
  it('lee entradas comprimidas y sin comprimir', async () => {
    const zip = blobOf(
      zipSync({
        'a.txt': [strToU8('hola '.repeat(500)), { level: 9 }],
        'b.txt': [strToU8('sin comprimir'), { level: 0 }],
      }),
    )
    const entries = await readZipEntries(zip)
    expect(entries.map((e) => e.name)).toEqual(['a.txt', 'b.txt'])
    expect(entries[0].method).toBe(8)
    expect(entries[1].method).toBe(0)
    expect(await text(await readEntryBlob(zip, entries[0]))).toBe('hola '.repeat(500))
    expect(await text(await readEntryBlob(zip, entries[1]))).toBe('sin comprimir')
  })

  it('rechaza archivos que no son zip', async () => {
    await expect(readZipEntries(new Blob(['esto no es un zip, ni de lejos']))).rejects.toThrow(ZipError)
    await expect(readZipEntries(new Blob(['x']))).rejects.toThrow(ZipError)
  })

  it('buildZip genera un zip (ZIP64) que se vuelve a leer igual', async () => {
    const inputs = [
      { name: 'manifest.json', data: new Blob(['{"ok":true}']) },
      { name: 'files/ñandú 日本.cbz', data: new Blob([new Uint8Array(100_000).fill(7)]) },
      { name: 'vacío.bin', data: new Blob([]) },
    ]
    const zip = await buildZip(inputs)
    const entries = await readZipEntries(zip)
    expect(entries.map((e) => e.name)).toEqual(inputs.map((i) => i.name))
    expect(await text(await readEntryBlob(zip, entries[0]))).toBe('{"ok":true}')
    const big = new Uint8Array(await (await readEntryBlob(zip, entries[1])).arrayBuffer())
    expect(big.length).toBe(100_000)
    expect(big.every((b) => b === 7)).toBe(true)
    expect(entries[2].size).toBe(0)
  })
})

describe('cbz', () => {
  it('ordena de forma natural e ignora lo que no son imágenes', async () => {
    const px = new Uint8Array([1, 2, 3])
    const zip = blobOf(
      zipSync({
        'cap/10.jpg': px,
        'cap/2.JPG': px,
        'cap/1.png': px,
        'cap/Thumbs.db': px,
        'cap/info.xml': px,
        '__MACOSX/cap/._1.png': px,
        'cap/.oculto.jpg': px,
        'cap/3.webp': px,
      }),
    )
    const cbz = await openCbz(zip)
    expect(cbz.pages.map((p) => p.name)).toEqual(['cap/1.png', 'cap/2.JPG', 'cap/3.webp', 'cap/10.jpg'])
    expect((await cbz.pageBlob(1)).type).toBe('image/jpeg')
  })

  it('falla con un mensaje claro si no hay imágenes', async () => {
    const zip = blobOf(zipSync({ 'leeme.txt': strToU8('nada') }))
    await expect(openCbz(zip)).rejects.toThrow(/no contiene imágenes/)
  })

  it('utilidades', () => {
    expect(['10', '1', '2'].sort(naturalCompare)).toEqual(['1', '2', '10'])
    expect(titleFromFileName('Mi título.CBZ')).toBe('Mi título')
  })
})

describe('clampPage', () => {
  it('deja la página dentro del rango del título', () => {
    expect(clampPage(4.7, 10)).toBe(4)
    expect(clampPage(-3, 10)).toBe(0)
    expect(clampPage(99, 10)).toBe(9)
    expect(clampPage(5, 0)).toBe(0)
  })
})
