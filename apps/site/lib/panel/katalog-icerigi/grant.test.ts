// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { mahalSatiri, sahteIstemci, yaziSatiri, type KayitliIstek } from './test-destek'
import { sekmeleriOku, yazilariOku } from './okuma'

/**
 * URN-379: bu ekranların seçtiği ve sıraladığı kolonlar, tablo SELECT grant'inin (M2 §11: tablo düzeyi SELECT geri alınır, iç kolonlar HARİÇ kolon düzeyi SELECT verilir)
 * ALT KÜMESİDİR. Kolon listesi migration SQL'inden okunur (create table gövdesi + sonradan eklenenlerin açık grant'i); `kaynak` ve `*_kaynak` iç kolondur.
 * Sınama gerçek okuma çağrılarının URL'sinden yapılır: okuma koduna kolon eklenirse bu test kırılır.
 */
const KOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..', 'supabase', 'migrations')
const oku = (ad: string): string => readFileSync(path.join(KOK, ad), 'utf8').replaceAll('\r\n', '\n')
const M1 = oku('20261208090000_katalog_tablolari_m1.sql')
const M2 = oku('20261208120000_katalog_yukle_m2.sql')

/** `create table if not exists public.<tablo> (` gövdesindeki kolon adları (kısıt ve boş satırlar hariç). */
function kolonlar(sql: string, tablo: string): string[] {
  const bas = sql.indexOf(`create table if not exists public.${tablo} (`)
  if (bas < 0) throw new Error(`tablo bulunamadı: ${tablo}`)
  const govde = sql.slice(bas).split('\n').slice(1)
  const sonuc: string[] = []
  for (const satir of govde) {
    if (satir.startsWith(')')) break
    const e = /^ {2}([a-z_0-9]+) /.exec(satir)
    if (e !== null && e[1] !== undefined && e[1] !== 'constraint') sonuc.push(e[1])
  }
  return sonuc
}

const icKolonMu = (kolon: string): boolean => kolon === 'kaynak' || kolon.endsWith('_kaynak')

/** Sonradan eklenen kolonların açık grant'i: `grant select (a, b) on public.<tablo> to anon, authenticated;` (tüm migration dosyaları). */
function acikGrantlar(tablo: string): string[] {
  const sonuc: string[] = []
  for (const dosya of readdirSync(KOK).filter((d) => d.endsWith('.sql'))) {
    for (const e of oku(dosya).matchAll(new RegExp(`grant select \\(([^)]*)\\) on public\\.${tablo} to anon, authenticated`, 'g'))) {
      sonuc.push(...(e[1] ?? '').split(',').map((k) => k.trim()).filter((k) => k !== ''))
    }
  }
  return sonuc
}

function izinli(tablo: string): Set<string> {
  return new Set([...kolonlar(M1, tablo).filter((k) => !icKolonMu(k)), ...acikGrantlar(tablo)])
}

function secilenler(istek: KayitliIstek | undefined): string[] {
  const sorgu = istek?.adres.searchParams
  const secim = (sorgu?.get('select') ?? '').split(',').map((k) => k.trim())
  const sira = (sorgu?.get('order') ?? '').split(',').map((o) => o.split('.')[0] ?? '')
  const suzgec = [...(sorgu?.keys() ?? [])].filter((k) => !['select', 'order', 'offset', 'limit'].includes(k))
  return [...new Set([...secim, ...sira, ...suzgec])].filter((k) => k !== '')
}

describe('kolon grant alt kümesi (M2 §11)', () => {
  it('katalog_tablolar() bu iki tabloyu kapsar: kolon kilidi onlara da uygulanır', () => {
    const bas = M2.indexOf('create or replace function public.katalog_tablolar()')
    const govde = M2.slice(bas, M2.indexOf('$f$;', bas + 200))
    expect(govde).toContain("'uygulama_mahal'")
    expect(govde).toContain("'icerik_yazi'")
  })

  it('iç kolon kuralı: kaynak ve *_kaynak (M2 katalog_ic_kolon)', () => {
    const bas = M2.indexOf('create or replace function public.katalog_ic_kolon')
    const govde = M2.slice(bas, bas + 900)
    expect(govde).toContain("p_kolon = 'kaynak'")
    expect(govde).toContain("p_kolon like '%\\_kaynak'")
  })

  it('uygulama_mahal: seçilen ve süzülen kolonlar izinli kümededir; kaynak seçilmez', async () => {
    const istekler: KayitliIstek[] = []
    await sekmeleriOku(sahteIstemci({ mahal: { veri: [mahalSatiri('konut', 'bina', 'Konut')] } }, istekler), '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30')
    const secilen = secilenler(istekler[0])
    expect(secilen.length).toBeGreaterThan(0)
    const izin = izinli('uygulama_mahal')
    expect(izin.has('kaynak')).toBe(false)
    expect(secilen.filter((k) => !izin.has(k))).toEqual([])
  })

  it('icerik_yazi: seçilen, sıralanan ve süzülen kolonlar izinli kümededir; kaynak seçilmez', async () => {
    const istekler: KayitliIstek[] = []
    await yazilariOku(sahteIstemci({ yazi: { veri: [yaziSatiri('a', 'Yazı')] } }, istekler), '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30')
    const secilen = secilenler(istekler[0])
    expect(secilen.length).toBeGreaterThan(0)
    const izin = izinli('icerik_yazi')
    expect(izin.has('kaynak')).toBe(false)
    expect(izin.has('guncelleme_tarihi')).toBe(true)
    expect(secilen.filter((k) => !izin.has(k))).toEqual([])
  })

  it('ayrıştırıcı sağlam: bilinen kolonlar bulunur, iç kolon dışarıda kalır', () => {
    const mahal = izinli('uygulama_mahal')
    for (const k of ['id', 'kod', 'tip', 'ad_tr', 'ad_en']) expect(mahal.has(k), k).toBe(true)
    expect(kolonlar(M1, 'icerik_yazi')).toContain('kaynak')
  })
})
