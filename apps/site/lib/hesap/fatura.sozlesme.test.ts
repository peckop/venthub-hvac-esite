// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { anahtarFarki, HESAP_FATURA_OKUNAN_KOLONLAR } from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import * as faturaModulu from './fatura'
import { FATURA_OKUNAN_KOLONLAR, siparisFaturalariniListele } from './fatura'
import { kokIcAktarmalar } from './mimari-bekci'
import { HESAP_HATA_ANAHTARLARI } from './ortak'
import {
  agYaniti,
  basari,
  dbHatasi,
  sahteVeritabani,
  secilenKolonlar,
  semaIhlalleri,
  sirali,
  tipKolonlari,
  type CagriKaydi,
  type TabloYuzeyi,
} from './test-destek'

/**
 * INV-SOZLESME-HESABIM-2 (yeni site) · fatura (order_invoices) okuma servisi, YENİ AYAK (STS-7 PR-2, sözleşme 9).
 *
 * Eski ayak: src/__tests__/conformance/sozlesme-hesabim.test.ts. Hesabım yüzeyi YALNIZ OKUMA ve yalnız sipariş kimliğiyle:
 * yazma (fatura kesme) yönetici işidir ve burada YOKTUR; yönetici ve iç kolonlar (issued_by, note, created_at) seçilmez.
 *
 * ⚠ ÖLÇÜLEN DURUM (eski ayakta pin testi var): `order_invoices` üzerinde müşteri SELECT politikası bugün YOKTUR; müşteri
 * oturumuyla bu servis RLS yüzünden her zaman BOŞ liste görür ve boşluğu "yetki yok"tan AYIRT EDEMEZ (PostgREST satırı gizler,
 * hata vermez). Hesabım ekranı faturaları göstermeden önce politika (URUN/Recep, migration) kararı gerekir. Servis sözleşmesi
 * politika gelince DEĞİŞMEZ; bu not ve pin testi birlikte güncellenir.
 */

const KULLANICI = 'u-1'
const TEMIZ = { eksik: [], fazla: [] }
const YUZEYLER: Record<string, TabloYuzeyi> = {
  // order_invoices'ta kullanıcı kolonu yok: sahiplik sipariş üzerinden, RLS ile (bu yüzden kullaniciSuzgeci yok).
  order_invoices: { okunan: HESAP_FATURA_OKUNAN_KOLONLAR, kullaniciSuzgeci: false },
}

const FATURA = { id: 'f-1', order_id: 'o-1', invoice_no: 'VH-2026-0001', invoice_date: '2026-12-01', invoice_type: 'e-arsiv' }
const HATA = (kod: keyof typeof HESAP_HATA_ANAHTARLARI) => ({ tur: 'hata', kod, sozlukAnahtari: HESAP_HATA_ANAHTARLARI[kod] })

describe('INV-SOZLESME-HESABIM-2 (yeni site) · fatura: kolon listesi ortak şemaya birebir uyar', () => {
  it('okunan liste = HESAP_FATURA_OKUNAN_KOLONLAR; yönetici ve iç kolonlar yok', () => {
    expect(anahtarFarki(FATURA_OKUNAN_KOLONLAR, HESAP_FATURA_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    const ileri: (typeof FATURA_OKUNAN_KOLONLAR)[number][] = [...HESAP_FATURA_OKUNAN_KOLONLAR]
    const geri: (typeof HESAP_FATURA_OKUNAN_KOLONLAR)[number][] = [...FATURA_OKUNAN_KOLONLAR]
    expect(ileri).toEqual(geri)
    expect(FATURA_OKUNAN_KOLONLAR.filter((k) => ['issued_by', 'note', 'created_at'].includes(k))).toEqual([])
  })

  it('sabotaj: issued_by sızarsa ya da kolon düşerse ölçüt KIRMIZI', () => {
    expect(anahtarFarki([...FATURA_OKUNAN_KOLONLAR, 'issued_by'], HESAP_FATURA_OKUNAN_KOLONLAR).fazla).toEqual(['issued_by'])
    expect(anahtarFarki(FATURA_OKUNAN_KOLONLAR.filter((k) => k !== 'invoice_no'), HESAP_FATURA_OKUNAN_KOLONLAR).eksik).toEqual(['invoice_no'])
  })
})

describe('siparisFaturalariniListele', () => {
  it('yalnız şemadaki kolonları seçer, sipariş süzgeci koyar, en yeni önce sıralar; tek çağrı, yazma yok', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([FATURA])) })
    expect(await siparisFaturalariniListele(db.istemci, 'o-1')).toEqual({ tur: 'tamam', faturalar: [FATURA] })
    expect(db.cagrilar).toHaveLength(1)
    const cagri = db.cagrilar[0]
    expect(cagri?.tablo).toBe('order_invoices')
    expect(cagri?.islem).toBe('select')
    expect(anahtarFarki(secilenKolonlar(cagri), HESAP_FATURA_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(cagri?.suzgecler).toEqual([{ tur: 'eq', kolon: 'order_id', deger: 'o-1' }])
    expect(cagri?.siralar).toEqual([{ kolon: 'created_at', artan: false }])
    for (const sira of cagri?.siralar ?? []) expect(tipKolonlari('order_invoices', 'Row')).toContain(sira.kolon)
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('boş veri hata DEĞİL: boş liste', async () => {
    expect(await siparisFaturalariniListele(sahteVeritabani({ yanit: sirali(basari([])) }).istemci, 'o-1')).toEqual({ tur: 'tamam', faturalar: [] })
    expect(await siparisFaturalariniListele(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci, 'o-1')).toEqual({ tur: 'tamam', faturalar: [] })
  })

  it('boş sipariş kimliği: gecersiz_girdi; ağa ve oturuma çıkılmaz', async () => {
    const db = sahteVeritabani()
    expect(await siparisFaturalariniListele(db.istemci, '  ')).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
    expect(db.oturum.cagri).toBe(0)
  })

  it('oturum yok: oturum_yok ve tabloya dokunulmaz (anonim çağrı sessiz boş liste görmez)', async () => {
    const db = sahteVeritabani({ kullanici: null })
    expect(await siparisFaturalariniListele(db.istemci, 'o-1')).toEqual(HATA('oturum_yok'))
    expect(db.cagrilar).toHaveLength(0)
  })

  it('hata yolları: ağ, yetki (RLS reddi), diğer; kişisel veri sızmaz', async () => {
    const sonuclar = [
      await siparisFaturalariniListele(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, 'o-1'),
      await siparisFaturalariniListele(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci, 'o-1'),
      await siparisFaturalariniListele(sahteVeritabani({ yanit: sirali(dbHatasi('XX000', 500)) }).istemci, 'o-1'),
    ]
    expect(sonuclar).toEqual([HATA('ag_hatasi'), HATA('yetki_yok'), HATA('veri_hatasi')])
    expect(JSON.stringify(sonuclar)).not.toMatch(/ayse|ECONNREFUSED/)
  })
})

describe('fatura.ts · hesabım yüzeyi salt okunur', () => {
  it('modül yalnız okuma işlevini ve kolon listesini dışa aktarır (fatura kesme/güncelleme yönetici işidir)', () => {
    expect(Object.keys(faturaModulu).sort()).toEqual(['FATURA_OKUNAN_KOLONLAR', 'siparisFaturalariniListele'])
  })

  it('sabotaj: yazma çağrısı, yönetici kolonu ve tablo dışı erişim denetçide KIRMIZI', () => {
    const kayit = (ek: Partial<CagriKaydi>): CagriKaydi => ({
      tablo: 'order_invoices',
      islem: 'select',
      secim: 'id',
      yuk: undefined,
      suzgecler: [],
      siralar: [],
      tekil: undefined,
      ...ek,
    })
    expect(semaIhlalleri([kayit({ islem: 'insert', secim: undefined, yuk: { invoice_no: 'x' } })], YUZEYLER, KULLANICI)).toEqual([
      'order_invoices.insert: bu tabloya yazılmaz',
      'order_invoices.insert: yazılan dışı kolon invoice_no',
    ])
    expect(semaIhlalleri([kayit({ secim: 'id,issued_by' })], YUZEYLER, KULLANICI)).toEqual(['order_invoices.select: okunan dışı kolon issued_by'])
    expect(semaIhlalleri([kayit({ islem: 'delete', secim: undefined })], YUZEYLER, KULLANICI)).toEqual(['order_invoices.delete: bu tablodan silinmez'])
  })
})

describe('fatura.ts · mimari karar: üretim kodu kök src\'yi içe aktarmaz', () => {
  const yol = fileURLToPath(new URL('./fatura.ts', import.meta.url))

  it('gerçek dosyada kök src içe aktarması yok; sabotajla KIRMIZI', () => {
    const kaynak = fs.readFileSync(yol, 'utf8')
    expect(kokIcAktarmalar(kaynak, yol)).toEqual([])
    expect(kokIcAktarmalar(`${kaynak}\nimport '../../../../src/lib/sozlesme/edgeSozlesmeleri'\n`, yol)).toEqual(['../../../../src/lib/sozlesme/edgeSozlesmeleri'])
  })
})
