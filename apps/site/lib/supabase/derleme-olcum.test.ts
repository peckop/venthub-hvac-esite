import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { derlemeYenidenDeneyenFetch } from './yeniden-dene'
import { buyukGruplar, olcumOzeti, olcumuSifirla, selectAdi, tabloAdi } from './derleme-olcum'

/** ALT-426: derleme okuma ölçümü yalnız SAYAR; davranışı, gövdeyi ve çalışma anını değiştirmez. */
const URL_AILE = 'https://x.supabase.co/rest/v1/katalog_aile?select=id,kod&limit=1000'
const kur = (yanit: () => Response, derlemede = true) => derlemeYenidenDeneyenFetch(async () => yanit(), async () => {}, () => derlemede)

describe('derleme okuma ölçümü (ALT-426)', () => {
  beforeEach(() => olcumuSifirla())

  it('tablo adı yalnız /rest/v1/ sonrasından alınır; sorgu dizesi, anahtar ve değer girmez', () => {
    expect(tabloAdi(URL_AILE)).toBe('katalog_aile')
    expect(tabloAdi('https://x.supabase.co/rest/v1/rpc/satis_kipi_oku')).toBe('rpc/satis_kipi_oku')
    expect(tabloAdi('https://ornek.test/baska')).toBe('diger')
  })

  it('derlemede başarılı okuma sayılır: istek 1, bayt gövde uzunluğu; yanıt gövdesi yine okunur', async () => {
    const govde = JSON.stringify([{ id: 1, kod: 'A' }])
    const yanit = await kur(() => new Response(govde))(URL_AILE)
    expect(await yanit.text()).toBe(govde)
    expect(olcumOzeti()).toEqual({ istek: 1, bayt: Buffer.byteLength(govde), tablolar: { katalog_aile: { istek: 1, bayt: Buffer.byteLength(govde) } } })
  })

  it('çalışma anında (derleme değil) hiçbir şey sayılmaz', async () => {
    await kur(() => new Response('[1,2,3]'), false)(URL_AILE)
    expect(olcumOzeti().istek).toBe(0)
  })

  it('RPC okumaları (POST /rest/v1/rpc/...) sayılır, tablo adı rpc/<ad>', async () => {
    await kur(() => new Response('[1,2]'))('https://x.supabase.co/rest/v1/rpc/get_family_detail', { method: 'POST' })
    expect(olcumOzeti().tablolar['rpc/get_family_detail']).toEqual({ istek: 1, bayt: 5 })
  })

  it('yazma (RPC dışı POST) ve hatalı yanıt sayılmaz', async () => {
    await kur(() => new Response('{}'))(URL_AILE, { method: 'POST' })
    await kur(() => new Response('{"code":"42501"}', { status: 403 }))(URL_AILE)
    expect(olcumOzeti().istek).toBe(0)
  })

  it('aynı tablonun ikinci okuması toplanır', async () => {
    const f = kur(() => new Response('12345'))
    await f(URL_AILE)
    await f(URL_AILE)
    expect(olcumOzeti().tablolar['katalog_aile']).toEqual({ istek: 2, bayt: 10 })
  })

  it('select adı yalnız kolon listesidir: süzgeç değeri, anahtar ve başka parametre günlüğe girmez (ALT-490)', () => {
    expect(selectAdi('https://x.supabase.co/rest/v1/katalog_model?select=id%2Cteknik&sku=eq.GIZLI-1&apikey=gizli')).toBe('id,teknik')
    expect(selectAdi('https://x.supabase.co/rest/v1/katalog_aile?select=id,katalog_model(id)&durum=eq.yayinda')).toBe('id,katalog_model(id)')
    expect(selectAdi('https://x.supabase.co/rest/v1/katalog_aile?durum=eq.yayinda')).toBe('*')
    expect(selectAdi('https://x.supabase.co/rest/v1/t?select=id,kod=eq.GIZLI')).toBe('?')
    expect(selectAdi('https://x.supabase.co/rest/v1/t?select=%E0%A4%A')).toBe('?')
    expect(selectAdi(`https://x.supabase.co/rest/v1/t?select=${'a'.repeat(601)}`)).toBe('?')
  })

  it('en büyük gruplar (tablo, select) bayta göre azalan, en çok on; süzgeç değeri çıktıda yok', async () => {
    const f = kur(() => new Response('12345'))
    await f('https://x.supabase.co/rest/v1/katalog_model?select=id&sku=eq.GIZLI-1')
    await f('https://x.supabase.co/rest/v1/katalog_model?select=id&sku=eq.GIZLI-2')
    await kur(() => new Response('1234567890123'))('https://x.supabase.co/rest/v1/katalog_aile?select=id,seri_kaydi')
    expect(buyukGruplar()).toEqual([
      { tablo: 'katalog_aile', select: 'id,seri_kaydi', istek: 1, bayt: 13 },
      { tablo: 'katalog_model', select: 'id', istek: 2, bayt: 10 },
    ])
    for (let i = 0; i < 15; i++) await kur(() => new Response('1'))(`https://x.supabase.co/rest/v1/t${i}?select=c${i}`)
    expect(buyukGruplar()).toHaveLength(10)
    expect(JSON.stringify(buyukGruplar())).not.toContain('GIZLI')
  })

  it('eski sitenin kopyaları birebir aynı (ölçüm ve yeniden deneme)', () => {
    const oku = (yol: string) => readFileSync(new URL(yol, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
    expect(oku('../../../../src/lib/supabase/derleme-olcum.ts')).toBe(oku('./derleme-olcum.ts'))
    expect(oku('../../../../src/lib/supabase/yenidenDene.ts')).toBe(oku('./yeniden-dene.ts'))
  })
})
