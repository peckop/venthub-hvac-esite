// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { KatalogOkumaHatasi } from './hata'
import { sahteVeritabani, type SatirVerisi } from './test-destek'
import { YASAL_KOLONLARI, YASAL_OZET_KOLONLARI } from './tipler'
import { YASAL_KOD_KALIBI, bugunTarihi, isoTarihGecerliMi, yasalKoduGecerliMi, yasalMetinGetir, yasalMetinleri, yururluktekiSurum } from './yasal'

/**
 * URN-197: yasal metin (`icerik_yasal`) okuma servisi. SÜRÜM KURALI (OPS onayı, kod ile testte aynı):
 *  - Aynı yasal kod için gösterilen sürüm, `durum = 'yayinda'` olanlar içinde `yururluk <= bugün` olan EN YENİ yürürlüklü sürümdür.
 *  - `yururluk = null` (OPS kararı c) "yürürlük tarihi belirtilmemiş" demektir: böyle bir sürüm aday DEĞİLDİR ve hiç gösterilmez (sürüm numarası ne olursa olsun,
 *    tek başına da, tarihli sürümle birlikte de). Aynı gün birden çok sürüm varsa en yeni `surum` (doğal sayısal sıra: 1.10 > 1.9; sayısal eşitte ham dizgi: 1.1 > 1.01).
 *  - Yürürlükte hiç tarihli sürüm yoksa (yalnız gelecek tarihli, yalnız tarihsiz ya da hiç kayıt yok) sonuç `null` olur; boş metin DÖNMEZ.
 * Beklenen değerler kodun kendisinden değil, bu kuraldan elle yazılmıştır.
 */
const BUGUN = '2026-12-14'

/** Tablo satırı: vitrin kolonlarına ek olarak iç kolonlar (kaynak, tenant_id, durum, zaman damgaları) da vardır; servis bunları sızdırmamalı. */
function satir(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'y-1',
    tenant_id: 'kiraci-1',
    kod: 'kvkk',
    baslik_tr: 'KVKK Aydınlatma Metni',
    baslik_en: 'Privacy Notice',
    govde_tr: 'Türkçe gövde',
    govde_en: 'English body',
    surum: '1.0',
    yururluk: '2025-01-01',
    durum: 'yayinda',
    kaynak: 'ic-not',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  }
}

const S1 = satir({ id: 'y-1', surum: '1.0', yururluk: '2025-01-01', govde_tr: 'eski gövde' })
const S2 = satir({ id: 'y-2', surum: '2.0', yururluk: '2026-06-01', govde_tr: 'güncel gövde' })
const S3_GELECEK = satir({ id: 'y-3', surum: '3.0', yururluk: '2027-01-01', govde_tr: 'gelecek gövde' })
const TASLAK = satir({ id: 'y-t', surum: '9.0', yururluk: '2026-11-01', durum: 'taslak' })
const ARSIV = satir({ id: 'y-a', surum: '8.0', yururluk: '2026-12-01', durum: 'arsiv' })
const CEREZ = satir({ id: 'c-1', kod: 'cerez', baslik_tr: 'Çerez Politikası', baslik_en: 'Cookie Policy', surum: '1.0', yururluk: '2025-03-01' })
const IADE = satir({ id: 'i-1', kod: 'iade', baslik_tr: 'İade Koşulları', baslik_en: null, govde_en: null, surum: '1.0', yururluk: '2026-02-01' })

function permutasyonlar<T>(dizi: readonly T[]): T[][] {
  if (dizi.length <= 1) return [[...dizi]]
  return dizi.flatMap((oge, i) => permutasyonlar([...dizi.slice(0, i), ...dizi.slice(i + 1)]).map((geri) => [oge, ...geri]))
}

afterEach(() => {
  vi.useRealTimers()
})

describe('yururluktekiSurum (saf sürüm seçimi)', () => {
  const surum = (ad: string, yururluk: string | null) => ({ surum: ad, yururluk })

  it.each([
    ['tek yürürlükte sürüm', [surum('1.0', '2026-01-01')], '1.0'],
    ['iki geçmiş sürüm: yürürlüğü en yeni olan', [surum('1.0', '2025-01-01'), surum('2.0', '2026-06-01')], '2.0'],
    ['gelecek tarihli sürüm atlanır, eskisi kalır', [surum('1.0', '2025-01-01'), surum('2.0', '2027-01-01')], '1.0'],
    ['sınır: yürürlük günü bugünün KENDİSİ dahildir', [surum('1.0', '2025-01-01'), surum('2.0', '2026-12-14')], '2.0'],
    ['sınır: yürürlük yarın ise henüz dahil değildir', [surum('1.0', '2025-01-01'), surum('2.0', '2026-12-15')], '1.0'],
    ['tarihsiz sürüm aday değildir: tarihli olan seçilir (tarihsizin sürüm numarası daha büyük olsa da)', [surum('9.0', null), surum('1.0', '2025-01-01')], '1.0'],
    ['tarihsiz sürüm aday değildir: tarihli yürürlükte olan, daha yeni numaralı tarihsizi ve gelecek tarihliyi geçer', [surum('9.0', null), surum('1.0', '2025-01-01'), surum('2.0', '2027-01-01')], '1.0'],
    ['aynı yürürlük günü: en yeni sürüm numarası (1.10 > 1.9)', [surum('1.9', '2026-01-01'), surum('1.10', '2026-01-01')], '1.10'],
  ])('%s', (_ad, girdi, beklenen) => {
    expect(yururluktekiSurum(girdi, BUGUN)?.surum).toBe(beklenen)
  })

  it.each([
    ['yalnız gelecek tarihli sürüm', [surum('2.0', '2027-01-01')]],
    ['yürürlük yarın', [surum('2.0', '2026-12-15')]],
    ['hiç sürüm yok', []],
    ['tek sürüm ve o tarihsiz (null)', [surum('1.0', null)]],
    ['yalnız tarihsiz sürümler (sürüm numarası ne olursa olsun)', [surum('1.9', null), surum('1.10', null), surum('1.2', null)]],
    ['tarihsiz sürüm ve yalnız gelecek tarihli sürüm', [surum('1.0', null), surum('2.0', '2027-01-01')]],
  ])('bulunamadı: %s -> null (boş metin ya da boş nesne değil)', (_ad, girdi) => {
    expect(yururluktekiSurum(girdi, BUGUN)).toBeNull()
  })

  it('biri tarihli (yürürlükte), biri tarihsiz iki sürüm: tarihli olan döner, iki giriş sırasında da', () => {
    const tarihli = surum('1.0', '2025-01-01')
    const tarihsiz = surum('2.0', null)
    expect(yururluktekiSurum([tarihli, tarihsiz], BUGUN)).toBe(tarihli)
    expect(yururluktekiSurum([tarihsiz, tarihli], BUGUN)).toBe(tarihli)
  })

  it('sonuç girdi sırasından bağımsızdır: dört sürümün 24 dizilişi de aynı sürümü seçer', () => {
    const dortlu = [surum('1.0', '2024-01-01'), surum('2.0', '2026-06-01'), surum('3.0', '2027-01-01'), surum('4.0', null)]
    const dizilisler = permutasyonlar(dortlu)
    expect(dizilisler).toHaveLength(24)
    for (const dizilis of dizilisler) expect(yururluktekiSurum(dizilis, BUGUN)?.surum).toBe('2.0')
  })

  // Doğal sayısal karşılaştırma '1.1' ile '1.01'i (ve '1' ile '01'i) EŞİT sayar, ama M1 tekilliği metin üzerindendir: ikisi aynı kodda ve aynı günde bir arada
  // bulunabilir. Eşitlikte sonucu veritabanı satır sırası belirlerse "girdi sırasından bağımsız" sözü çiğnenir; ikinci anahtar ham dizgidir.
  it.each([
    ['1.1', '1.01', '1.1'],
    ['1', '01', '1'],
    ['v2', 'v02', 'v2'],
  ])('sayısal olarak eşit etiketler (%s, %s): ham dizgi sırası belirler (%s), iki giriş sırasında da, aynı günde', (a, b, beklenen) => {
    for (const dizilis of permutasyonlar([{ surum: a, yururluk: '2026-01-01' }, { surum: b, yururluk: '2026-01-01' }])) {
      expect(yururluktekiSurum(dizilis, BUGUN)?.surum, dizilis.map((s) => s.surum).join(' ')).toBe(beklenen)
    }
  })

  it('üç sayısal eşdeğer etiket (1.1, 1.01, 1.001): altı diziliş de 1.1 seçer', () => {
    const uclu = [surum('1.01', '2026-01-01'), surum('1.1', '2026-01-01'), surum('1.001', '2026-01-01')]
    const dizilisler = permutasyonlar(uclu)
    expect(dizilisler).toHaveLength(6)
    for (const dizilis of dizilisler) expect(yururluktekiSurum(dizilis, BUGUN)?.surum).toBe('1.1')
  })

  it('girdiyi değiştirmez (dondurulmuş dizi ve satır), seçilen satırı olduğu gibi (aynı nesne) döner', () => {
    const a = Object.freeze({ surum: '1.0', yururluk: '2025-01-01', ek: 1 })
    const b = Object.freeze({ surum: '2.0', yururluk: '2026-06-01', ek: 2 })
    const girdi = Object.freeze([a, b])
    expect(yururluktekiSurum(girdi, BUGUN)).toBe(b)
    expect(girdi).toEqual([a, b])
  })

  it.each(['', '2026-12-1', '14.12.2026', '2026-13-45', '2026-02-30', '2026-12-14T00:00:00Z', ' 2026-12-14', '2026-12-14 ', 'bugün'])(
    'geçersiz bugün (%j) RangeError fırlatır: veri boş olsa da (hata veriye bağlı değildir)',
    (bugun) => {
      expect(() => yururluktekiSurum([], bugun)).toThrow(RangeError)
      expect(() => yururluktekiSurum([{ surum: '1.0', yururluk: '2025-01-01' }], bugun)).toThrow(RangeError)
    },
  )

  it.each(['14.12.2026', '2026-12-1', '2026-02-30', ''])('ISO tarihi olmayan yürürlük değeri (%j) sessizce sıralanmaz: RangeError', (bozuk) => {
    expect(() => yururluktekiSurum([{ surum: '1.0', yururluk: bozuk }], BUGUN)).toThrow(RangeError)
  })
})

describe('isoTarihGecerliMi ve yasalKoduGecerliMi', () => {
  it('isoTarihGecerliMi: yalnız gerçek takvim günü (YYYY-AA-GG) geçer', () => {
    for (const gecerli of ['2026-12-14', '2024-02-29', '2000-01-01']) expect(isoTarihGecerliMi(gecerli), gecerli).toBe(true)
    for (const gecersiz of ['2026-02-29', '2026-04-31', '2026-00-10', '2026-12-00', '2026-1-01', '26-12-14', '2026/12/14', '']) {
      expect(isoTarihGecerliMi(gecersiz), gecersiz).toBe(false)
    }
  })

  it('yasalKoduGecerliMi: veritabanı CHECK kalıbı (küçük harf, rakam, tek tire ile ayrılan parçalar)', () => {
    for (const gecerli of ['kvkk', 'cerez', 'kullanim-kosullari', 'a1', '2-x', 'mesafeli-satis-sozlesmesi']) expect(yasalKoduGecerliMi(gecerli), gecerli).toBe(true)
    for (const gecersiz of ['', 'KVKK', 'kvkk_x', '-kvkk', 'kvkk-', 'kvkk--x', 'a b', '../x', 'kvkk\n', 'kvkk ']) expect(yasalKoduGecerliMi(gecersiz), JSON.stringify(gecersiz)).toBe(false)
  })

  it('kalıp migration CHECK kısıtıyla birebir aynıdır (icerik_yasal_kod_ck): servis ile veritabanı ayrışamaz', () => {
    const migration = readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..', 'supabase', 'migrations', '20261208090000_katalog_tablolari_m1.sql'),
      'utf8',
    ).replace(/\r\n/g, '\n')
    const eslesme = /constraint icerik_yasal_kod_ck check \(kod ~ '([^']+)'\)/.exec(migration)
    expect(eslesme, 'migration CHECK satırı bulunamadı').not.toBeNull()
    expect(YASAL_KOD_KALIBI.source).toBe(eslesme?.[1])
  })
})

describe('bugunTarihi (Europe/Istanbul takvim günü)', () => {
  it.each([
    ['2026-12-14T12:00:00Z', '2026-12-14'],
    ['2026-12-14T20:59:59Z', '2026-12-14'],
    ['2026-12-14T21:00:00Z', '2026-12-15'],
    ['2026-12-31T21:00:00Z', '2027-01-01'],
    ['2026-06-30T20:59:59Z', '2026-06-30'],
    ['2026-06-30T21:00:00Z', '2026-07-01'],
  ])('%s -> %s (UTC+3, yaz saati yok)', (an, beklenen) => {
    expect(bugunTarihi(new Date(an))).toBe(beklenen)
  })

  it('argümansız çağrı gerçek saati kullanır', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-14T21:30:00Z'))
    expect(bugunTarihi()).toBe('2026-12-15')
  })
})

describe('yasalMetinGetir', () => {
  it('yürürlükteki en yeni sürümü verir; taslak ve arşiv sürüm (daha yeni olsa da), gelecek sürüm ve başka kodun metni gelmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { icerik_yasal: [S3_GELECEK, TASLAK, S1, CEREZ, ARSIV, S2] } })
    const metin = await yasalMetinGetir(istemci, 'kvkk', BUGUN)
    expect(metin).toMatchObject({ id: 'y-2', kod: 'kvkk', surum: '2.0', yururluk: '2026-06-01', govde_tr: 'güncel gövde' })
  })

  it('yürürlük günü geldiğinde (tarih ilerleyince) yeni sürüm görünür; bir gün önce eskisi kalır', async () => {
    const yarin = satir({ id: 'y-4', surum: '4.0', yururluk: '2026-12-15', govde_tr: 'yarının gövdesi' })
    const { istemci } = sahteVeritabani({ tablolar: { icerik_yasal: [S1, S2, yarin] } })
    expect((await yasalMetinGetir(istemci, 'kvkk', '2026-12-14'))?.surum).toBe('2.0')
    expect((await yasalMetinGetir(istemci, 'kvkk', '2026-12-15'))?.surum).toBe('4.0')
    expect((await yasalMetinGetir(istemci, 'kvkk', '2027-06-01'))?.surum).toBe('4.0')
  })

  it('sayısal eşdeğer etiketler (1.1 ve 1.01, aynı gün): veritabanı satır sırası ne olursa olsun aynı sürüm gelir', async () => {
    const a = satir({ id: 'e-1', surum: '1.1', yururluk: '2026-06-01', govde_tr: 'bir nokta bir' })
    const b = satir({ id: 'e-2', surum: '1.01', yururluk: '2026-06-01', govde_tr: 'bir nokta sıfır bir' })
    const ileri = sahteVeritabani({ tablolar: { icerik_yasal: [a, b] } })
    const geri = sahteVeritabani({ tablolar: { icerik_yasal: [b, a] } })
    expect((await yasalMetinGetir(ileri.istemci, 'kvkk', BUGUN))?.id).toBe('e-1')
    expect((await yasalMetinGetir(geri.istemci, 'kvkk', BUGUN))?.id).toBe('e-1')
  })

  it('yayından kalkan (arşivlenen) en yeni sürümün yerine bir önceki yürürlüklü sürüm gelir', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { icerik_yasal: [S1, { ...S2, durum: 'arsiv' }] } })
    expect((await yasalMetinGetir(istemci, 'kvkk', BUGUN))?.surum).toBe('1.0')
  })

  it('bulunamadı: yalnız gelecek tarihli sürüm, hiç kayıt ya da yalnız başka kod -> null (boş metin değil)', async () => {
    const gelecek = sahteVeritabani({ tablolar: { icerik_yasal: [S3_GELECEK] } })
    expect(await yasalMetinGetir(gelecek.istemci, 'kvkk', BUGUN)).toBeNull()
    const bos = sahteVeritabani({ tablolar: {} })
    expect(await yasalMetinGetir(bos.istemci, 'kvkk', BUGUN)).toBeNull()
    const baska = sahteVeritabani({ tablolar: { icerik_yasal: [CEREZ] } })
    expect(await yasalMetinGetir(baska.istemci, 'kvkk', BUGUN)).toBeNull()
    const yalnizTaslak = sahteVeritabani({ tablolar: { icerik_yasal: [TASLAK, ARSIV] } })
    expect(await yasalMetinGetir(yalnizTaslak.istemci, 'kvkk', BUGUN)).toBeNull()
  })

  it('tarihsiz (null yürürlük) sürüm aday değildir: tarihli yürürlükteki sürüm iki satır sırasında da döner, tek başına tarihsiz sürüm bulunamadıdır (null)', async () => {
    const tarihsiz = satir({ id: 'y-n', surum: '9.0', yururluk: null, govde_tr: 'tarihsiz gövde' })
    const ileri = sahteVeritabani({ tablolar: { icerik_yasal: [tarihsiz, S1] } })
    const geri = sahteVeritabani({ tablolar: { icerik_yasal: [S1, tarihsiz] } })
    expect((await yasalMetinGetir(ileri.istemci, 'kvkk', BUGUN))?.id).toBe('y-1')
    expect((await yasalMetinGetir(geri.istemci, 'kvkk', BUGUN))?.id).toBe('y-1')
    const tek = sahteVeritabani({ tablolar: { icerik_yasal: [tarihsiz] } })
    expect(await yasalMetinGetir(tek.istemci, 'kvkk', BUGUN)).toBeNull()
    const cok = sahteVeritabani({ tablolar: { icerik_yasal: [tarihsiz, { ...tarihsiz, id: 'y-n2', surum: '10.0' }] } })
    expect(await yasalMetinGetir(cok.istemci, 'kvkk', BUGUN)).toBeNull()
  })

  it('iki dilin kolonları olduğu gibi döner: eksik dil Türkçeyle DOLDURULMAZ, null kalır', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { icerik_yasal: [IADE] } })
    expect(await yasalMetinGetir(istemci, 'iade', BUGUN)).toEqual({
      id: 'i-1',
      kod: 'iade',
      baslik_tr: 'İade Koşulları',
      baslik_en: null,
      govde_tr: 'Türkçe gövde',
      govde_en: null,
      surum: '1.0',
      yururluk: '2026-02-01',
    })
  })

  it('iç kolonlar sızmaz: tenant_id, durum, kaynak ve zaman damgaları dönmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { icerik_yasal: [S2] } })
    const metin = await yasalMetinGetir(istemci, 'kvkk', BUGUN)
    expect(metin).not.toBeNull()
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) expect(metin, `${yasak} sızdı`).not.toHaveProperty(yasak)
    expect(Object.keys(metin ?? {}).sort()).toEqual([...YASAL_KOLONLARI].sort())
  })

  it('tek sorgu atar: izin listesi kolonları, kod ve yayında süzgeci; sürüm seçimi sorguda değil kodda yapılır (sıra ve tarih süzgeci yok)', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { icerik_yasal: [S1, S2] } })
    await yasalMetinGetir(istemci, 'kvkk', BUGUN)
    expect(cagrilar).toEqual([
      {
        tablo: 'icerik_yasal',
        secim: YASAL_KOLONLARI.join(','),
        suzgecler: [
          { tur: 'eq', kolon: 'kod', deger: 'kvkk' },
          { tur: 'eq', kolon: 'durum', deger: 'yayinda' },
        ],
        siralar: [],
        tekil: false,
      },
    ])
  })

  it.each(['', 'KVKK', 'kvkk_x', '-kvkk', 'kvkk-', 'kvkk--x', 'a b', '../etc/passwd', "kvkk'; drop table x;--"])(
    'kural dışı kod (%j) sorgu atmadan null verir (veritabanında böyle kod olamaz)',
    async (kod) => {
      const { istemci, cagrilar } = sahteVeritabani({ tablolar: { icerik_yasal: [S2] } })
      expect(await yasalMetinGetir(istemci, kod, BUGUN)).toBeNull()
      expect(cagrilar).toEqual([])
    },
  )

  it('geçersiz bugün RangeError fırlatır ve sorgu atmaz (kural dışı kodda da: parametre hatası veriye bağlı değildir)', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { icerik_yasal: [S2] } })
    await expect(yasalMetinGetir(istemci, 'kvkk', '14.12.2026')).rejects.toThrow(RangeError)
    await expect(yasalMetinGetir(istemci, 'KVKK', '14.12.2026')).rejects.toThrow(RangeError)
    expect(cagrilar).toEqual([])
  })

  it('bugün verilmezse gerçek (İstanbul) tarih kullanılır', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const yarin = satir({ id: 'y-4', surum: '4.0', yururluk: '2026-12-15' })
    const { istemci } = sahteVeritabani({ tablolar: { icerik_yasal: [S1, S2, yarin] } })
    // UTC 20:59 hâlâ 14 Aralık İstanbul; 21:00'de 15 Aralık başlar ve 4.0 yürürlüğe girer.
    vi.setSystemTime(new Date('2026-12-14T20:59:59Z'))
    expect((await yasalMetinGetir(istemci, 'kvkk'))?.surum).toBe('2.0')
    vi.setSystemTime(new Date('2026-12-14T21:00:00Z'))
    expect((await yasalMetinGetir(istemci, 'kvkk'))?.surum).toBe('4.0')
  })

  it('veritabanı hatası yutulmaz ve "bulunamadı"ya (null) çevrilmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {}, hatalar: { icerik_yasal: { message: 'bağlantı koptu', code: '08006' } } })
    await expect(yasalMetinGetir(istemci, 'kvkk', BUGUN)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'icerik_yasal', kod: '08006' })
    await expect(yasalMetinGetir(istemci, 'kvkk', BUGUN)).rejects.toBeInstanceOf(KatalogOkumaHatasi)
  })

  it('yetki hatası (42501) da yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {}, hatalar: { icerik_yasal: { message: 'permission denied', code: '42501' } } })
    await expect(yasalMetinGetir(istemci, 'kvkk', BUGUN)).rejects.toMatchObject({ tablo: 'icerik_yasal', kod: '42501' })
  })
})

describe('yasalMetinleri (yürürlükteki her kodun tek sürümü)', () => {
  it('her kod için yürürlükteki sürümü verir, kod sırasıyla; yürürlükte sürümü olmayan kod listede yoktur', async () => {
    const gelecekKod = satir({ id: 'g-1', kod: 'yeni-metin', surum: '1.0', yururluk: '2027-01-01' })
    const { istemci } = sahteVeritabani({ tablolar: { icerik_yasal: [S1, S2, S3_GELECEK, IADE, TASLAK, CEREZ, ARSIV, gelecekKod] } })
    const liste = await yasalMetinleri(istemci, BUGUN)
    expect(liste.map((m) => [m.kod, m.surum])).toEqual([
      ['cerez', '1.0'],
      ['iade', '1.0'],
      ['kvkk', '2.0'],
    ])
  })

  it('özet kolonları döner: gövde ve iç kolonlar yoktur (liste ağır metni taşımaz)', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { icerik_yasal: [S2, CEREZ] } })
    const liste = await yasalMetinleri(istemci, BUGUN)
    expect(liste).toHaveLength(2)
    for (const kayit of liste) {
      for (const yasak of ['govde_tr', 'govde_en', 'tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) expect(kayit, `${yasak} sızdı`).not.toHaveProperty(yasak)
      expect(Object.keys(kayit).sort()).toEqual([...YASAL_OZET_KOLONLARI].sort())
    }
  })

  it('yalnız tarihsiz (null yürürlük) sürümü olan kod listede yoktur; tarihli sürümü de varsa o sürümle listededir', async () => {
    const yalnizTarihsiz = satir({ id: 't-1', kod: 'tarihsiz-metin', surum: '1.0', yururluk: null })
    const karisik = satir({ id: 'k-9', kod: 'cerez', surum: '9.0', yururluk: null })
    const { istemci } = sahteVeritabani({ tablolar: { icerik_yasal: [yalnizTarihsiz, karisik, CEREZ, S2] } })
    expect((await yasalMetinleri(istemci, BUGUN)).map((m) => [m.kod, m.surum])).toEqual([
      ['cerez', '1.0'],
      ['kvkk', '2.0'],
    ])
    const sadece = sahteVeritabani({ tablolar: { icerik_yasal: [yalnizTarihsiz] } })
    expect(await yasalMetinleri(sadece.istemci, BUGUN)).toEqual([])
  })

  it('gelecek sürüm yürürlük gününde listeye girer (aynı seçim kuralı, aynı bugün)', async () => {
    const yarin = satir({ id: 'y-4', surum: '4.0', yururluk: '2026-12-15' })
    const { istemci } = sahteVeritabani({ tablolar: { icerik_yasal: [S1, yarin] } })
    expect((await yasalMetinleri(istemci, '2026-12-14')).map((m) => m.surum)).toEqual(['1.0'])
    expect((await yasalMetinleri(istemci, '2026-12-15')).map((m) => m.surum)).toEqual(['4.0'])
  })

  it('tek sorgu atar: özet kolonları ve yayında süzgeci (kod süzgeci yok); veri yoksa boş dizi (hata değil)', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { icerik_yasal: [S2] } })
    await yasalMetinleri(istemci, BUGUN)
    expect(cagrilar).toEqual([
      {
        tablo: 'icerik_yasal',
        secim: YASAL_OZET_KOLONLARI.join(','),
        suzgecler: [{ tur: 'eq', kolon: 'durum', deger: 'yayinda' }],
        siralar: [],
        tekil: false,
      },
    ])
    const bos = sahteVeritabani({ tablolar: {} })
    expect(await yasalMetinleri(bos.istemci, BUGUN)).toEqual([])
  })

  it('geçersiz bugün RangeError fırlatır ve sorgu atmaz', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { icerik_yasal: [S2] } })
    await expect(yasalMetinleri(istemci, '2026-13-45')).rejects.toThrow(RangeError)
    expect(cagrilar).toEqual([])
  })

  it('veritabanı hatası yutulmaz ve boş listeye çevrilmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {}, hatalar: { icerik_yasal: { message: 'bağlantı koptu', code: '08006' } } })
    await expect(yasalMetinleri(istemci, BUGUN)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'icerik_yasal', kod: '08006' })
  })
})
