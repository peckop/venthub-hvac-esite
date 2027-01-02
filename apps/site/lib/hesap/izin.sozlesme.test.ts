// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { anahtarFarki } from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import { izinleriOku, RIZA_KAYNAKLARI, RIZA_OKUNAN_KOLONLAR, RIZA_TURLERI, rizaGeriAl, rizaVer, type RizaVerGirdisi } from './izin'
import { HESAP_HATA_ANAHTARLARI } from './ortak'
import { agYaniti, basari, bul, dbHatasi, SIZINTI_METNI, sahteVeritabani, type SahteYanit } from './test-destek'

/**
 * INV-SOZLESME-HESABIM-5 (yeni site) · iletişim izni servisi (ALT-399). Müşteri KENDİ izin durumunu `riza_durumum()` ile OKUR, `riza_ver()` ve `riza_geri_al()` ile yazar.
 * ⚠ En önemli kilitler: (1) HİÇBİR RPC'ye KULLANICI KİMLİĞİ ya da ZAMAN gitmez (okuma argümansız; yazma yalnız tür, sürüm, özet, kaynak); (2) oturum yoksa RPC HİÇ çağrılmaz;
 * (3) OKUNAMADI ≠ İZİN YOK: hata "izin verilmedi" olarak döndürülmez; (4) bozuk satır sessizce atlanmaz; (5) tabloya (kullanici_riza) DOĞRUDAN gidilmez.
 * Başka kullanıcının kaydının DB'de dönmediği, anon'un reddedildiği ve geri çekme/idempotensi gerçek Postgres'te ölçülür (`src/__tests__/conformance/kullanici-riza-pg.test.ts`).
 */

const KULLANICI = 'u-1'
const BASKA = 'u-2'
const HATA = (kod: keyof typeof HESAP_HATA_ANAHTARLARI) => ({ tur: 'hata', kod, sozlukAnahtari: HESAP_HATA_ANAHTARLARI[kod] })
const OZET = 'a'.repeat(64)

type Satir = Record<string, unknown>
const satir = (ek: Satir = {}): Satir => ({ tur: 'sepet_hatirlatma', verildi: true, zaman: '2026-12-22T08:00:00Z', metin_surumu: 'sepet-hatirlatma-taslak-1.tr', kaynak: 'hesap', ...ek })
const GIRDI: RizaVerGirdisi = { tur: 'sepet_hatirlatma', kaynak: 'hesap', metinSurumu: 'sepet-hatirlatma-taslak-1.tr', metinOzeti: OZET }

/** Tipteki bir RPC imzasının Args ve Returns kolonları (database.types.ts metninden). */
function rpcTipi(ad: string): { kolonlar: string[]; args: string } {
  const tip = fs.readFileSync(fileURLToPath(new URL('../../../../src/types/database.types.ts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n')
  const blok = new RegExp(`\\n {6}${ad}: \\{\\n([\\s\\S]*?)\\n {6}\\}\\n`).exec(tip)?.[1]
  if (blok === undefined) throw new Error(`database.types.ts içinde ${ad} yok`)
  const donus = /Returns: \{\n([\s\S]*?)\n {8}\}\[\]/.exec(blok)?.[1] ?? ''
  const args = /Args: ([\s\S]*?)\n {8}Returns/.exec(blok)?.[1]?.replace(/\s+/g, ' ').trim() ?? ''
  return { kolonlar: donus.split('\n').map((s) => /^ {10}(\w+): /.exec(s)?.[1] ?? '').filter((k) => k !== ''), args }
}

describe('INV-SOZLESME-HESABIM-5 (yeni site) · izin: okuma listesi ve argümanlar veritabanı tipine bağlı', () => {
  it('okunan kolonlar RPC dönüş tipiyle BİREBİR aynı küme; okuma RPC\'si argümansız', () => {
    const tip = rpcTipi('riza_durumum')
    expect(anahtarFarki(RIZA_OKUNAN_KOLONLAR, tip.kolonlar)).toEqual({ eksik: [], fazla: [] })
    expect(tip.args).toBe('Record<PropertyKey, never>')
  })

  it('yazma RPC\'lerinin argümanları: kullanıcı kimliği ve zaman YOK (tür, sürüm, özet, kaynak / yalnız tür)', () => {
    expect(rpcTipi('riza_ver').args).toBe('{ p_kaynak: string p_metin_hash: string p_metin_surumu: string p_tur: string }')
    expect(rpcTipi('riza_geri_al').args).toBe('{ p_tur: string }')
    for (const ad of ['riza_durumum', 'riza_ver', 'riza_geri_al']) expect(rpcTipi(ad).args).not.toMatch(/user|kullanici|uid|zaman|tarih|tenant/i)
  })

  it('özet ve kiracı okuma listesinde YOK; tür ve kaynak listeleri DB kısıtlarıyla aynı (migration metni)', () => {
    expect(RIZA_OKUNAN_KOLONLAR.filter((k) => ['metin_hash', 'tenant_id', 'user_id', 'id'].includes(k))).toEqual([])
    const mig = fs.readFileSync(fileURLToPath(new URL('../../../../supabase/migrations/20261224130000_kullanici_riza.sql', import.meta.url)), 'utf8')
    const liste = (kisit: string): string[] => [...(new RegExp(`${kisit} +check \\(((?:tur|kaynak) (?:in \\([^)]*\\)|= '[a-z_]+'))\\)`).exec(mig)?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((m) => m[1] ?? '')
    expect(liste('kullanici_riza_tur_ck')).toEqual([...RIZA_TURLERI])
    expect(liste('kullanici_riza_kaynak_ck')).toEqual([...RIZA_KAYNAKLARI])
  })
})

afterEach(() => vi.restoreAllMocks())

describe('izinleriOku · kimlik ve oturum', () => {
  it('oturum yok: oturum_yok; RPC HİÇ çağrılmaz', async () => {
    const db = sahteVeritabani({ kullanici: null, yanit: () => basari([satir()]) })
    expect(await izinleriOku(db.istemci)).toEqual(HATA('oturum_yok'))
    expect(db.cagrilar).toEqual([])
  })

  it('oturum sunucusuna ulaşılamadı (ağ): ag_hatasi, "giriş yap" DEĞİL; RPC çağrılmaz', async () => {
    const db = sahteVeritabani({ oturumHatasi: { name: 'AuthRetryableFetchError', message: SIZINTI_METNI }, yanit: () => basari([satir()]) })
    expect(await izinleriOku(db.istemci)).toEqual(HATA('ag_hatasi'))
    expect(db.cagrilar).toEqual([])
  })

  it('RPC argümansız çağrılır: kimlik, süzgeç, kolon seçimi ya da gövde taşımaz; her oturum kullanıcısı için aynı çağrı; tabloya doğrudan gidilmez', async () => {
    for (const kullanici of [KULLANICI, BASKA]) {
      const db = sahteVeritabani({ kullanici: { id: kullanici, email: `${kullanici}@example.test` }, yanit: () => basari([satir()]) })
      await izinleriOku(db.istemci)
      expect(db.cagrilar).toHaveLength(1)
      expect(db.cagrilar[0]).toMatchObject({ tablo: 'riza_durumum', islem: 'rpc', yuk: undefined, suzgecler: [], secim: undefined })
      expect(JSON.stringify(db.cagrilar)).not.toContain(kullanici)
      expect(db.cagrilar.some((k) => k.tablo === 'kullanici_riza')).toBe(false)
    }
  })

  it('çağıran fazladan kimlik verse (tip aşılsa) bile YOK SAYILIR: RPC yine argümansız çağrılır', async () => {
    const db = sahteVeritabani({ yanit: () => basari([satir()]) })
    const kotuye = izinleriOku as unknown as (s: unknown, ...ek: unknown[]) => ReturnType<typeof izinleriOku>
    await kotuye(db.istemci, BASKA, { kullanici_id: BASKA })
    expect(bul(db.cagrilar, 'riza_durumum', 'rpc')?.yuk).toBeUndefined()
    expect(JSON.stringify(db.cagrilar)).not.toContain(BASKA)
  })
})

describe('izinleriOku · sonuç', () => {
  it('satır yok: bilinen HER tür için "yok" (başarılı okumada izin verilmedi); verildi ve geri çekildi satırları durumuyla döner', async () => {
    const bos = sahteVeritabani({ yanit: () => basari([]) })
    expect(await izinleriOku(bos.istemci)).toEqual({
      tur: 'tamam',
      izinler: [
        { tur: 'sepet_hatirlatma', durum: 'yok', zaman: null },
      ],
    })
    const dolu = sahteVeritabani({
      yanit: () => basari([satir({ verildi: false, zaman: '2026-12-23T10:00:00Z', kaynak: 'odeme' })]),
    })
    expect(await izinleriOku(dolu.istemci)).toEqual({
      tur: 'tamam',
      izinler: [
        { tur: 'sepet_hatirlatma', durum: 'geri_alindi', zaman: '2026-12-23T10:00:00Z' },
      ],
    })
  })

  it('data null (boş yanıt gövdesi) başarılı boş okumadır; dizi olmayan gövde veri_hatasi', async () => {
    expect(await izinleriOku(sahteVeritabani({ yanit: () => basari(null) }).istemci)).toMatchObject({ tur: 'tamam' })
    expect(await izinleriOku(sahteVeritabani({ yanit: () => basari({ tur: 'sepet_hatirlatma' }) }).istemci)).toEqual(HATA('veri_hatasi'))
  })

  it('fazla kolon (özet, kiracı, kullanıcı) sonuçta HİÇBİR yerde yok', async () => {
    const sizan = satir({ metin_hash: OZET, tenant_id: 'gizli-kiraci', user_id: BASKA, id: 7 })
    const sonuc = await izinleriOku(sahteVeritabani({ yanit: () => basari([sizan]) }).istemci)
    expect(JSON.stringify(sonuc)).not.toMatch(/gizli-kiraci|u-2|metin_hash|tenant_id|user_id/)
    expect(JSON.stringify(sonuc)).not.toContain(OZET)
  })

  it('tanınmayan tür (bu sürümde ekranı olmayan) yok sayılır; bilinen türler etkilenmez', async () => {
    const sonuc = await izinleriOku(sahteVeritabani({ yanit: () => basari([satir({ tur: 'yeni_tur' }), satir()]) }).istemci)
    expect(sonuc).toMatchObject({ tur: 'tamam' })
    expect(sonuc.tur === 'tamam' && sonuc.izinler.map((i) => i.tur)).toEqual(['sepet_hatirlatma'])
  })

  it.each([
    ['verildi boolean değil', satir({ verildi: 'true' })],
    ['zaman yok', satir({ zaman: null })],
    ['zaman geçersiz', satir({ zaman: 'dün' })],
    ['kaynak tanınmıyor', satir({ kaynak: 'eposta' })],
    ['tür metin değil', satir({ tur: 5 })],
    ['satır nesne değil', 'metin'],
  ])('bozuk satır (%s): bütün sonuç veri_hatasi (sessizce atlanıp kalan "tam durum" diye sunulmaz)', async (_ad, ham) => {
    expect(await izinleriOku(sahteVeritabani({ yanit: () => basari([satir(), ham]) }).istemci)).toEqual(HATA('veri_hatasi'))
  })

  it('aynı tür iki kez gelirse veri_hatasi (RPC tür başına tek satır döner; çift satır tutarsızlıktır)', async () => {
    expect(await izinleriOku(sahteVeritabani({ yanit: () => basari([satir(), satir({ verildi: false })]) }).istemci)).toEqual(HATA('veri_hatasi'))
  })

  it.each([
    ['RLS/yetki reddi', () => dbHatasi('42501', 403), 'yetki_yok'],
    ['sorgu hatası', () => dbHatasi('XX000', 500), 'veri_hatasi'],
    ['ağ hatası', () => agYaniti(), 'ag_hatasi'],
  ] as Array<[string, () => SahteYanit, keyof typeof HESAP_HATA_ANAHTARLARI]>)('%s: OKUNAMADI hata döner, "izin yok" DEĞİL; ham ileti sonuca girmez', async (_ad, yanit, kod) => {
    const sonuc = await izinleriOku(sahteVeritabani({ yanit }).istemci)
    expect(sonuc).toEqual(HATA(kod))
    expect(sonuc.tur).toBe('hata')
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
  })

  it('RPC fırlatırsa (ağ koptu) ag_hatasi; fırlatılan ileti sızmaz', async () => {
    const sonuc = await izinleriOku(
      sahteVeritabani({
        yanit: () => {
          throw new Error(SIZINTI_METNI)
        },
      }).istemci,
    )
    expect(sonuc).toEqual(HATA('ag_hatasi'))
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
  })
})

describe('rizaVer', () => {
  it('RPC argümanları TAM olarak tür, sürüm, özet, kaynaktır: kullanıcı kimliği ve zaman yok; sonuç güncel durumdur', async () => {
    const db = sahteVeritabani({ yanit: () => basari([satir()]) })
    expect(await rizaVer(db.istemci, GIRDI)).toEqual({ tur: 'tamam', izin: { tur: 'sepet_hatirlatma', durum: 'verildi', zaman: '2026-12-22T08:00:00Z' } })
    const cagri = bul(db.cagrilar, 'riza_ver', 'rpc')
    expect(cagri?.yuk).toEqual({ p_tur: 'sepet_hatirlatma', p_metin_surumu: 'sepet-hatirlatma-taslak-1.tr', p_metin_hash: OZET, p_kaynak: 'hesap' })
    expect(JSON.stringify(db.cagrilar)).not.toContain(KULLANICI)
    expect(db.cagrilar).toHaveLength(1)
  })

  it('oturum yok: oturum_yok ve RPC HİÇ çağrılmaz; ağ hatası ag_hatasi', async () => {
    const yok = sahteVeritabani({ kullanici: null })
    expect(await rizaVer(yok.istemci, GIRDI)).toEqual(HATA('oturum_yok'))
    expect(yok.cagrilar).toEqual([])
    expect(await rizaVer(sahteVeritabani({ yanit: () => agYaniti() }).istemci, GIRDI)).toEqual(HATA('ag_hatasi'))
  })

  it.each([
    ['bilinmeyen tür', { ...GIRDI, tur: 'abonelik' }],
    ['bilinmeyen kaynak', { ...GIRDI, kaynak: 'eposta' }],
    ['boş sürüm', { ...GIRDI, metinSurumu: '' }],
    ['61 karakterlik sürüm', { ...GIRDI, metinSurumu: 'x'.repeat(61) }],
    ['büyük harfli özet', { ...GIRDI, metinOzeti: 'A'.repeat(64) }],
    ['kısa özet', { ...GIRDI, metinOzeti: 'a'.repeat(63) }],
    ['özet metin değil', { ...GIRDI, metinOzeti: undefined }],
  ])('geçersiz girdi (%s): ağa ÇIKILMAZ, oturum bile sorulmaz', async (_ad, girdi) => {
    const db = sahteVeritabani({ yanit: () => basari([satir()]) })
    expect(await rizaVer(db.istemci, girdi as never)).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toEqual([])
    expect(db.oturum.cagri).toBe(0)
  })

  it('DB hata kodları sınıflanır: 42501 yetki_yok, 22023 veri_hatasi; RPC başka türün satırını döndürürse veri_hatasi; çok satır veri_hatasi', async () => {
    expect(await rizaVer(sahteVeritabani({ yanit: () => dbHatasi('42501', 403) }).istemci, GIRDI)).toEqual(HATA('yetki_yok'))
    expect(await rizaVer(sahteVeritabani({ yanit: () => dbHatasi('22023', 400) }).istemci, GIRDI)).toEqual(HATA('veri_hatasi'))
    expect(await rizaVer(sahteVeritabani({ yanit: () => basari([satir({ tur: 'yeni_tur' })]) }).istemci, GIRDI)).toEqual(HATA('veri_hatasi'))
    expect(await rizaVer(sahteVeritabani({ yanit: () => basari([satir(), satir()]) }).istemci, GIRDI)).toEqual(HATA('veri_hatasi'))
    expect(await rizaVer(sahteVeritabani({ yanit: () => basari([]) }).istemci, GIRDI)).toMatchObject({ tur: 'tamam', izin: { durum: 'yok' } })
  })
})

describe('rizaGeriAl', () => {
  it('RPC argümanı YALNIZ türdür; geri çekilmiş durum döner; kimlik ve zaman gitmez', async () => {
    const db = sahteVeritabani({ yanit: () => basari([satir({ verildi: false, zaman: '2026-12-24T09:00:00Z' })]) })
    expect(await rizaGeriAl(db.istemci, 'sepet_hatirlatma')).toEqual({ tur: 'tamam', izin: { tur: 'sepet_hatirlatma', durum: 'geri_alindi', zaman: '2026-12-24T09:00:00Z' } })
    expect(bul(db.cagrilar, 'riza_geri_al', 'rpc')?.yuk).toEqual({ p_tur: 'sepet_hatirlatma' })
    expect(JSON.stringify(db.cagrilar)).not.toContain(KULLANICI)
  })

  it('hiç kaydı olmayan kullanıcı: boş yanıt "yok" (hata değil); oturum yoksa RPC çağrılmaz; geçersiz tür ağa çıkmaz', async () => {
    expect(await rizaGeriAl(sahteVeritabani({ yanit: () => basari([]) }).istemci, 'sepet_hatirlatma')).toEqual({ tur: 'tamam', izin: { tur: 'sepet_hatirlatma', durum: 'yok', zaman: null } })
    const yok = sahteVeritabani({ kullanici: null })
    expect(await rizaGeriAl(yok.istemci, 'sepet_hatirlatma')).toEqual(HATA('oturum_yok'))
    expect(yok.cagrilar).toEqual([])
    const gecersiz = sahteVeritabani()
    expect(await rizaGeriAl(gecersiz.istemci, 'abonelik' as never)).toEqual(HATA('gecersiz_girdi'))
    expect(gecersiz.cagrilar).toEqual([])
    expect(gecersiz.oturum.cagri).toBe(0)
  })

  it('yazma yüzeyi: bu modül hiçbir yolda tabloya (from) gitmez; yalnız rpc', async () => {
    const db = sahteVeritabani({ yanit: () => basari([satir()]) })
    await izinleriOku(db.istemci)
    await rizaVer(db.istemci, GIRDI)
    await rizaGeriAl(db.istemci, 'sepet_hatirlatma')
    expect([...new Set(db.cagrilar.map((k) => k.islem))]).toEqual(['rpc'])
    expect(db.cagrilar.map((k) => k.tablo)).toEqual(['riza_durumum', 'riza_ver', 'riza_geri_al'])
  })
})
