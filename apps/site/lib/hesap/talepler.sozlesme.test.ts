// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { anahtarFarki } from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import { kokIcAktarmalar } from './mimari-bekci'
import { HESAP_HATA_ANAHTARLARI } from './ortak'
import * as taleplerModulu from './talepler'
import { TALEP_OKUNAN_KOLONLAR, talepleriListele } from './talepler'
import {
  agYaniti,
  basari,
  bul,
  bulHepsi,
  dbHatasi,
  SIZINTI_METNI,
  sahteVeritabani,
  type CagriKaydi,
  type SahteYanit,
  semaIhlalleri,
  type TabloYuzeyi,
} from './test-destek'

/**
 * INV-SOZLESME-HESABIM-4 (yeni site) · talep servisi (ALT-392). Müşteri KENDİ gönderdiği talepleri `hesap_taleplerim()` RPC'siyle OKUR; yazma yüzeyi yoktur.
 * ⚠ En önemli kilitler: (1) RPC'ye KİMLİK GİTMEZ (argümansız çağrı; kimlik yalnız DB'de `auth.uid()`); (2) oturum yoksa RPC HİÇ çağrılmaz;
 * (3) RPC fazla kolon döndürse bile (e-posta, telefon, ek_not, kiracı...) sonuçta yoktur; (4) okunamadı ≠ kayıt yok.
 * Başka kullanıcının satırının DB'de dönmediği gerçek Postgres'te ölçülür (`src/__tests__/conformance/hesap-talepler-pg.test.ts`); bu dosya servisin
 * o izolasyonu BOZACAK bir şey yapmadığını (kimlik taşımamak, tabloya doğrudan gitmemek) kilitler.
 */

const KULLANICI = 'u-1'
const BASKA = 'u-2'
const TEMIZ = { eksik: [], fazla: [] }
const HATA = (kod: keyof typeof HESAP_HATA_ANAHTARLARI) => ({ tur: 'hata', kod, sozlukAnahtari: HESAP_HATA_ANAHTARLARI[kod] })

// Yazma, güncelleme ve silme yüzeyi TANIMSIZ; tabloya doğrudan erişim ihlal sayılır (tek yol RPC). RPC "tablo" adıyla kaydolur ve kolon seçimi yoktur.
const YUZEYLER: Record<string, TabloYuzeyi> = { hesap_taleplerim: { okunan: [], kullaniciSuzgeci: false } }

type Satir = Record<string, unknown>

function rpcSatiri(ek: Satir = {}): Satir {
  return {
    id: '3f9a1c20-0000-4000-8000-000000000003',
    tur: 'teklif',
    durum: 'alindi',
    created_at: '2026-12-23T09:30:00Z',
    urun_sayisi: 2,
    urun_adedi: 5,
    toplam: 2,
    ...ek,
  }
}

const IKI_SATIR = [
  rpcSatiri({ id: '3f9a1c20-0000-4000-8000-000000000003', created_at: '2026-12-23T09:30:00Z' }),
  rpcSatiri({ id: '8b2d4e10-0000-4000-8000-000000000002', tur: 'geri-arama', durum: 'teklif_gonderildi', created_at: '2026-12-21T14:00:00Z', urun_sayisi: 0, urun_adedi: 0 }),
]

/** Tipteki `hesap_taleplerim` imzasının Returns kolonları ve Args biçimi (database.types.ts metninden). */
function rpcTipi(): { kolonlar: string[]; argumansiz: boolean } {
  const tip = fs.readFileSync(fileURLToPath(new URL('../../../../src/types/database.types.ts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n')
  const blok = /\n {6}hesap_taleplerim: \{\n([\s\S]*?)\n {6}\}\n/.exec(tip)?.[1]
  if (blok === undefined) throw new Error('database.types.ts içinde hesap_taleplerim yok')
  const donus = /Returns: \{\n([\s\S]*?)\n {8}\}\[\]/.exec(blok)?.[1] ?? ''
  return { kolonlar: donus.split('\n').map((s) => /^ {10}(\w+): /.exec(s)?.[1] ?? '').filter((k) => k !== ''), argumansiz: /Args: Record<PropertyKey, never>/.test(blok) }
}

describe('INV-SOZLESME-HESABIM-4 (yeni site) · talep: okuma listesi veritabanı tipine bağlı', () => {
  it('okunan kolonlar RPC dönüş tipiyle BİREBİR aynı küme (olmayan kolon uydurulmaz, eksik kalmaz); RPC argümansızdır', () => {
    const tip = rpcTipi()
    expect(anahtarFarki(TALEP_OKUNAN_KOLONLAR, tip.kolonlar)).toEqual(TEMIZ)
    expect(tip.argumansiz).toBe(true)
  })

  it('iç ve kişisel alanlar okuma listesinde YOK', () => {
    const yasak = ['kullanici_id', 'tenant_id', 'ad', 'eposta', 'telefon', 'firma', 'ek_not', 'ihtiyac', 'urunler', 'red_nedeni', 'bildirim_durumu', 'saklama_bitis', 'kvkk_aydinlatma_surumu', 'kvkk_onay_zamani']
    expect(TALEP_OKUNAN_KOLONLAR.filter((k) => yasak.includes(k))).toEqual([])
  })

  it('sabotaj: olmayan ya da kişisel kolon listeye girerse ölçüt KIRMIZI', () => {
    const tip = rpcTipi().kolonlar
    expect(anahtarFarki([...TALEP_OKUNAN_KOLONLAR, 'eposta'], tip).fazla).toEqual(['eposta'])
    expect(anahtarFarki(TALEP_OKUNAN_KOLONLAR.filter((k) => k !== 'id'), tip)).toEqual({ eksik: ['id'], fazla: [] })
  })
})

afterEach(() => vi.restoreAllMocks())

describe('talepleriListele · kimlik ve oturum', () => {
  it('oturum yok: oturum_yok; RPC ve tablo HİÇ çağrılmaz', async () => {
    const db = sahteVeritabani({ kullanici: null, yanit: () => basari(IKI_SATIR) })
    expect(await talepleriListele(db.istemci)).toEqual(HATA('oturum_yok'))
    expect(db.oturum.cagri).toBe(1)
    expect(db.cagrilar).toEqual([])
  })

  it('oturum sunucusuna ulaşılamadı (ağ): ag_hatasi, "giriş yap" DEĞİL; RPC çağrılmaz', async () => {
    const db = sahteVeritabani({ oturumHatasi: { name: 'AuthRetryableFetchError', message: SIZINTI_METNI }, yanit: () => basari(IKI_SATIR) })
    expect(await talepleriListele(db.istemci)).toEqual(HATA('ag_hatasi'))
    expect(db.cagrilar).toEqual([])
    const firlat = sahteVeritabani({ oturumFirlat: true, yanit: () => basari(IKI_SATIR) })
    expect(await talepleriListele(firlat.istemci)).toEqual(HATA('ag_hatasi'))
    expect(firlat.cagrilar).toEqual([])
  })

  it('RPC argümansız çağrılır: kimlik, süzgeç, kolon seçimi ya da gövde taşımaz; her oturum kullanıcısı için aynı çağrı', async () => {
    for (const kullanici of [KULLANICI, BASKA]) {
      const db = sahteVeritabani({ kullanici: { id: kullanici, email: `${kullanici}@example.test` }, yanit: () => basari(IKI_SATIR) })
      await talepleriListele(db.istemci)
      expect(db.cagrilar).toHaveLength(1)
      const cagri = db.cagrilar[0] as CagriKaydi
      expect(cagri).toMatchObject({ tablo: 'hesap_taleplerim', islem: 'rpc', yuk: undefined, suzgecler: [], secim: undefined })
      expect(JSON.stringify(cagri)).not.toContain(kullanici)
    }
  })

  it('çağıran fazladan kimlik verse (tip aşılsa) bile YOK SAYILIR: RPC yine argümansız çağrılır', async () => {
    const db = sahteVeritabani({ yanit: () => basari(IKI_SATIR) })
    const kotuye = talepleriListele as unknown as (s: unknown, ...ek: unknown[]) => ReturnType<typeof talepleriListele>
    await kotuye(db.istemci, BASKA, { kullanici_id: BASKA, user_id: BASKA })
    expect(bul(db.cagrilar, 'hesap_taleplerim', 'rpc')?.yuk).toBeUndefined()
    expect(JSON.stringify(db.cagrilar)).not.toContain(BASKA)
  })

  it('tek çağrı, tek yol: satis_talep tablosuna DOĞRUDAN gidilmez (tabloyu müşteri okuyamaz; RPC tek yoldur); şema ihlali yok', async () => {
    const db = sahteVeritabani({ yanit: () => basari(IKI_SATIR) })
    await talepleriListele(db.istemci)
    expect(bulHepsi(db.cagrilar, 'satis_talep', 'select')).toEqual([])
    expect([...new Set(db.cagrilar.map((k) => k.islem))]).toEqual(['rpc'])
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })
})

describe('talepleriListele · sonuç', () => {
  it('sıralı satırlar sözleşmedeki alanlarla döner; toplam sunucudan gelir; fazla kolon (e-posta, telefon, ek_not, kiracı, kullanıcı) sonuçta HİÇBİR yerde yok', async () => {
    const sizan = IKI_SATIR.map((s) => ({ ...s, eposta: 'gizli@example.test', telefon: '5550000000', ek_not: 'gizli not', tenant_id: 'gizli-kiraci', kullanici_id: BASKA, ihtiyac: 'gizli ihtiyac', urunler: [{ ad: 'gizli urun' }] }))
    const db = sahteVeritabani({ yanit: () => basari(sizan) })
    const sonuc = await talepleriListele(db.istemci)
    expect(sonuc).toEqual({
      tur: 'tamam',
      toplam: 2,
      talepler: [
        { id: '3f9a1c20-0000-4000-8000-000000000003', tur: 'teklif', durum: 'alindi', created_at: '2026-12-23T09:30:00Z', urun_sayisi: 2, urun_adedi: 5 },
        { id: '8b2d4e10-0000-4000-8000-000000000002', tur: 'geri-arama', durum: 'teklif_gonderildi', created_at: '2026-12-21T14:00:00Z', urun_sayisi: 0, urun_adedi: 0 },
      ],
    })
    const metin = JSON.stringify(sonuc)
    for (const sizinti of ['gizli@example.test', '5550000000', 'gizli not', 'gizli-kiraci', BASKA, 'gizli ihtiyac', 'gizli urun', 'eposta', 'telefon', 'tenant_id', 'kullanici_id']) expect(metin).not.toContain(sizinti)
  })

  it('kayıt yok: boş liste ve toplam 0 (HATA DEĞİL); data null da boş sayılır', async () => {
    for (const yanit of [basari([]), basari(null)]) {
      const db = sahteVeritabani({ yanit: () => yanit })
      expect(await talepleriListele(db.istemci)).toEqual({ tur: 'tamam', talepler: [], toplam: 0 })
    }
  })

  it('toplam GERÇEK sayıdır: liste 100 satırken toplam 105 olabilir; toplam listeden küçük gelirse liste uzunluğu esas alınır', async () => {
    const yuz = Array.from({ length: 100 }, (_, i) => rpcSatiri({ id: `3f9a1c20-0000-4000-8000-${String(i).padStart(12, '0')}`, toplam: 105 }))
    const buyuk = await talepleriListele(sahteVeritabani({ yanit: () => basari(yuz) }).istemci)
    expect(buyuk.tur === 'tamam' && buyuk.talepler.length).toBe(100)
    expect(buyuk.tur === 'tamam' && buyuk.toplam).toBe(105)
    const kucuk = await talepleriListele(sahteVeritabani({ yanit: () => basari(IKI_SATIR.map((s) => ({ ...s, toplam: 1 }))) }).istemci)
    expect(kucuk.tur === 'tamam' && kucuk.toplam).toBe(2)
  })

  it.each([
    ['kimliksiz satır', rpcSatiri({ id: '' })],
    ['kimlik dize değil', rpcSatiri({ id: 5 })],
    ['tür eksik', rpcSatiri({ tur: undefined })],
    ['durum sayı', rpcSatiri({ durum: 1 })],
    ['tarih eksik', rpcSatiri({ created_at: null })],
    ['ürün sayısı dize', rpcSatiri({ urun_sayisi: '2' })],
    ['ürün adedi negatif', rpcSatiri({ urun_adedi: -1 })],
    ['ürün adedi ondalıklı', rpcSatiri({ urun_adedi: 1.5 })],
    ['toplam NaN', rpcSatiri({ toplam: Number.NaN })],
    ['toplam eksik', rpcSatiri({ toplam: undefined })],
  ])('bozuk satır (%s): veri_hatasi; kalan satırlar sessizce "tam liste" diye sunulmaz', async (_ad, bozuk) => {
    const db = sahteVeritabani({ yanit: () => basari([rpcSatiri(), bozuk]) })
    expect(await talepleriListele(db.istemci)).toEqual(HATA('veri_hatasi'))
  })

  it.each([
    ['nesne', { id: 'x' }],
    ['dize', 'talep'],
    ['sayı', 3],
  ])('dizi olmayan yanıt (%s): veri_hatasi', async (_ad, ham) => {
    expect(await talepleriListele(sahteVeritabani({ yanit: () => basari(ham) }).istemci)).toEqual(HATA('veri_hatasi'))
  })

  it('satır olmayan öğe (null, dize) veri_hatasi', async () => {
    expect(await talepleriListele(sahteVeritabani({ yanit: () => basari([null]) }).istemci)).toEqual(HATA('veri_hatasi'))
    expect(await talepleriListele(sahteVeritabani({ yanit: () => basari(['x']) }).istemci)).toEqual(HATA('veri_hatasi'))
  })
})

describe('talepleriListele · hata sınıflaması (okunamadı ≠ kayıt yok)', () => {
  const yanitla = (yanit: SahteYanit) => sahteVeritabani({ yanit: () => yanit })

  it.each([
    ['RLS/yetki reddi 42501', dbHatasi('42501', 403), 'yetki_yok'],
    ['geçersiz JWT PGRST301', dbHatasi('PGRST301', 401), 'yetki_yok'],
    ['işlev yok (42883, migration inmedi)', dbHatasi('42883', 404), 'veri_hatasi'],
    ['sunucu hatası', dbHatasi('XX000', 500), 'veri_hatasi'],
    ['ağ yok (durum 0)', agYaniti(), 'ag_hatasi'],
  ] as const)('%s: %s', async (_ad, yanit, kod) => {
    const sonuc = await talepleriListele(yanitla(yanit).istemci)
    expect(sonuc).toEqual(HATA(kod))
    // Ham ileti, ayrıntı, e-posta ya da kimlik sonuca ASLA girmez.
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
    expect(JSON.stringify(sonuc)).not.toContain('ayse@example.com')
  })

  it('RPC çağrısı fırlatırsa ag_hatasi (ağ koptu); mesaj sızmaz', async () => {
    const db = sahteVeritabani({
      yanit: () => {
        throw new Error(SIZINTI_METNI)
      },
    })
    const sonuc = await talepleriListele(db.istemci)
    expect(sonuc).toEqual(HATA('ag_hatasi'))
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
  })

  it('hata yolunda konsola ve günlüğe HİÇBİR şey yazılmaz', async () => {
    const konsol = [vi.spyOn(console, 'error').mockImplementation(() => undefined), vi.spyOn(console, 'warn').mockImplementation(() => undefined), vi.spyOn(console, 'log').mockImplementation(() => undefined)]
    await talepleriListele(yanitla(dbHatasi('XX000', 500)).istemci)
    await talepleriListele(yanitla(agYaniti()).istemci)
    await talepleriListele(sahteVeritabani({ kullanici: null }).istemci)
    for (const k of konsol) expect(k).not.toHaveBeenCalled()
  })
})

describe('talepler.ts · yalnız okuma ve mimari', () => {
  const yol = fileURLToPath(new URL('./talepler.ts', import.meta.url))
  const kaynak = fs.readFileSync(yol, 'utf8')

  it('modül yalnız okuma işlevini ve kolon sözleşmesini dışa aktarır (yazma yüzeyi yok); RPC adı tek ve sabit', () => {
    expect(Object.keys(taleplerModulu).sort()).toEqual(['TALEP_OKUNAN_KOLONLAR', 'talepleriListele'])
    expect(kaynak.match(/\.rpc\(/g)).toHaveLength(1)
    expect(kaynak).toContain(".rpc('hesap_taleplerim')")
  })

  it('kaynakta yazma, service_role, select(*), konsol ya da kimlik argümanı yok', () => {
    const kod = kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    expect(kod).not.toMatch(/\.(insert|update|upsert|delete)\(/)
    expect(kod).not.toMatch(/service_role|SERVICE_ROLE/)
    expect(kod).not.toMatch(/select\(\s*['"`]\*/)
    expect(kod).not.toMatch(/console\./)
    expect(kod).not.toMatch(/\.from\(/)
    expect(kod).not.toMatch(/async function talepleriListele\(supabase: SupabaseClient<Database>,/)
  })

  it('gerçek dosyada kök src içe aktarması yok; sabotajla KIRMIZI', () => {
    expect(kokIcAktarmalar(kaynak, yol)).toEqual([])
    expect(kokIcAktarmalar(`${kaynak}\nconst m = await import(\`../../../../src/lib/\${ad}\`)\n`, yol)).toEqual(['../../../../src/lib/${ad}'])
  })
})
