import { describe, expect, it } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { buildZip, readEntryBlob, readZipEntries, ZipError } from '../src/services/zip'
import { naturalCompare, openCbz, titleFromFileName } from '../src/services/cbz'
import { clampPage } from '../src/db/types'
import { expandBundles } from '../src/services/import'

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

  it('cada página devuelve su propio contenido, con y sin compresión', async () => {
    const zip = blobOf(
      zipSync({
        '1.jpg': [strToU8('página uno'), { level: 0 }],
        '2.jpg': [strToU8('página dos '.repeat(50)), { level: 9 }],
        '3.jpg': [strToU8('página tres'), { level: 0 }],
      }),
    )
    const cbz = await openCbz(zip)
    const pages = await Promise.all([2, 0, 1].map((index) => cbz.pageBlob(index)))
    expect(await Promise.all(pages.map(text))).toEqual(['página tres', 'página uno', 'página dos '.repeat(50)])
    expect(pages.map((page) => page.type)).toEqual(['image/jpeg', 'image/jpeg', 'image/jpeg'])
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

describe('zip de archivos (descarga de una carpeta de Drive)', () => {
  const cbzBytes = (pages: number) =>
    zipSync(Object.fromEntries(Array.from({ length: pages }, (_, i) => [`${i + 1}.jpg`, new Uint8Array([i + 1])])))

  it('se desdobla en un archivo por cada cbz que contiene', async () => {
    const bundle = new File(
      [
        zipSync({
          'doujins/B 10.cbz': [cbzBytes(2), { level: 6 }],
          'doujins/B 2.cbz': [cbzBytes(3), { level: 0 }],
          '__MACOSX/doujins/._B 2.cbz': new Uint8Array([1]),
          'doujins/notas.txt': strToU8('x'),
        }),
      ],
      'drive-download.zip',
    )
    const sources = await expandBundles([bundle])
    expect(sources.map((s) => s.name)).toEqual(['B 2.cbz', 'B 10.cbz'])
    expect((await openCbz(await sources[0].read())).pages.length).toBe(3)
    expect((await openCbz(await sources[1].read())).pages.length).toBe(2)
    expect(sources[1].size).toBe((await sources[1].read()).size)
  })

  it('deja como están los cómics normales y los archivos que no son zip', async () => {
    const comic = new File([cbzBytes(2)], 'comic.cbz')
    const broken = new File(['no es un zip'], 'roto.zip')
    const sources = await expandBundles([comic, broken])
    expect(sources.map((s) => s.name)).toEqual(['comic.cbz', 'roto.zip'])
    expect(await sources[0].read()).toBe(comic)
  })

  it('rechaza una copia de seguridad con un mensaje que indica dónde restaurarla', async () => {
    const copia = new File(
      [zipSync({ 'manifest.json': strToU8('{}'), 'covers/a.webp': new Uint8Array([1]), 'files/a.cbz': cbzBytes(1) })],
      'koma-copia.zip',
    )
    const [source] = await expandBundles([copia])
    await expect(source.read()).rejects.toThrow(/copia de seguridad/)
  })
})
