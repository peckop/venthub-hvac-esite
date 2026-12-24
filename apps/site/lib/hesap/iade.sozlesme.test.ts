// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { anahtarFarki, HESAP_IADE_OKUNAN_KOLONLAR, HESAP_IADE_YAZILAN_KOLONLAR } from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import * as iadeModulu from './iade'
import { IADE_OKUNAN_KOLONLAR, IADE_YAZILAN_KOLONLAR, iadeleriListele, iadeTalebiOlustur, type IadeTalebiGirdisi } from './iade'
import { kokIcAktarmalar } from './mimari-bekci'
import { HESAP_HATA_ANAHTARLARI } from './ortak'
import {
  agYaniti,
  basari,
  bul,
  dbHatasi,
  sahteVeritabani,
  secilenKolonlar,
  semaIhlalleri,
  sirali,
  tipKolonlari,
  yukAnahtarlari,
  yukDegeri,
  type CagriKaydi,
  type TabloYuzeyi,
} from './test-destek'

/**
 * INV-SOZLESME-HESABIM-2 (yeni site) · iade servisi, YENİ AYAK (STS-7 PR-2, sözleşme 9).
 *
 * Eski ayak: src/__tests__/conformance/sozlesme-hesabim.test.ts. Müşteri iadelerini OKUR ve talep AÇAR; iade DURUMU istemcide
 * YAZILMAZ (kural 11: durum monoton ve yöneticiden/Edge'den gelir). `iade_istemci_kayit_bekcisi` tetiği istemciden status ≠
 * 'requested', refund_amount, admin_notes, approved_at, processed_at, completed_at yazımını ve her UPDATE'i reddeder; bu servis
 * zaten o alanları ve güncelleme/silme yüzeyini hiç taşımaz (modül yalnız iki işlev dışa aktarır).
 */

const KULLANICI = 'u-1'
const TEMIZ = { eksik: [], fazla: [] }
const YUZEYLER: Record<string, TabloYuzeyi> = {
  // Güncelleme ve silme yüzeyi TANIMSIZ: herhangi bir UPDATE/DELETE denetçide ihlaldir.
  venthub_returns: { okunan: HESAP_IADE_OKUNAN_KOLONLAR, yazilan: HESAP_IADE_YAZILAN_KOLONLAR, kullaniciSuzgeci: true },
}

const IADE = { id: 'r-1', order_id: 'o-1', reason: 'Hasarlı geldi', description: 'Fan kanadı kırık', status: 'requested', created_at: '2026-12-02T10:00:00Z' }
const GIRDI: IadeTalebiGirdisi = { order_id: 'o-1', reason: 'Hasarlı geldi', description: 'Fan kanadı kırık' }
const HATA = (kod: keyof typeof HESAP_HATA_ANAHTARLARI) => ({ tur: 'hata', kod, sozlukAnahtari: HESAP_HATA_ANAHTARLARI[kod] })

describe('INV-SOZLESME-HESABIM-2 (yeni site) · iade: kolon listeleri ortak şemaya birebir uyar', () => {
  it('okunan ve yazılan listeler = HESAP_IADE_* (iki yönde atanabilirlik dahil)', () => {
    expect(anahtarFarki(IADE_OKUNAN_KOLONLAR, HESAP_IADE_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(anahtarFarki(IADE_YAZILAN_KOLONLAR, HESAP_IADE_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    const ileri: (typeof IADE_YAZILAN_KOLONLAR)[number][] = [...HESAP_IADE_YAZILAN_KOLONLAR]
    const geri: (typeof HESAP_IADE_YAZILAN_KOLONLAR)[number][] = [...IADE_YAZILAN_KOLONLAR]
    expect(ileri).toEqual(geri)
  })

  it('yazılan listede durum ve yönetici alanları YOK; okunan listede admin_notes ve refund_amount YOK', () => {
    expect(IADE_YAZILAN_KOLONLAR.filter((k) => ['status', 'refund_amount', 'admin_notes', 'approved_at', 'processed_at', 'completed_at', 'requested_at'].includes(k))).toEqual([])
    expect(IADE_OKUNAN_KOLONLAR.filter((k) => ['admin_notes', 'refund_amount', 'user_id', 'tenant_id'].includes(k))).toEqual([])
  })

  it('sabotaj: status yazılan listeye girerse ya da okunan listeye admin_notes sızarsa ölçüt KIRMIZI', () => {
    expect(anahtarFarki([...IADE_YAZILAN_KOLONLAR, 'status'], HESAP_IADE_YAZILAN_KOLONLAR).fazla).toEqual(['status'])
    expect(anahtarFarki([...IADE_OKUNAN_KOLONLAR, 'admin_notes'], HESAP_IADE_OKUNAN_KOLONLAR).fazla).toEqual(['admin_notes'])
  })
})

describe('iadeleriListele', () => {
  it('yalnız şemadaki kolonları seçer, kullanıcı süzgeci koyar, en yeni önce; yazma yok', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([IADE])) })
    expect(await iadeleriListele(db.istemci)).toEqual({ tur: 'tamam', iadeler: [IADE] })
    const cagri = db.cagrilar[0]
    expect(db.cagrilar).toHaveLength(1)
    expect(cagri?.tablo).toBe('venthub_returns')
    expect(anahtarFarki(secilenKolonlar(cagri), HESAP_IADE_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(cagri?.suzgecler).toEqual([{ tur: 'eq', kolon: 'user_id', deger: KULLANICI }])
    expect(cagri?.siralar).toEqual([{ kolon: 'created_at', artan: false }])
    expect(cagri?.limit).toBe(100)
    for (const sira of cagri?.siralar ?? []) expect(tipKolonlari('venthub_returns', 'Row')).toContain(sira.kolon)
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('boş veri hata DEĞİL; oturum yok → oturum_yok ve tabloya dokunulmaz; ağ ve yetki hataları', async () => {
    expect(await iadeleriListele(sahteVeritabani({ yanit: sirali(basari([])) }).istemci)).toEqual({ tur: 'tamam', iadeler: [] })
    expect(await iadeleriListele(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci)).toEqual({ tur: 'tamam', iadeler: [] })
    const db = sahteVeritabani({ kullanici: null })
    expect(await iadeleriListele(db.istemci)).toEqual(HATA('oturum_yok'))
    expect(db.cagrilar).toHaveLength(0)
    expect(await iadeleriListele(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci)).toEqual(HATA('ag_hatasi'))
    expect(await iadeleriListele(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci)).toEqual(HATA('yetki_yok'))
  })
})

describe('iadeTalebiOlustur', () => {
  it('INSERT yükü şemadaki YAZILAN kolonlarla birebir ve elle çözülmüş örnekle aynı; user_id oturumdan; DURUM YAZILMAZ', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(IADE)) })
    expect(await iadeTalebiOlustur(db.istemci, GIRDI)).toEqual({ tur: 'tamam', iade: IADE })
    const insert = bul(db.cagrilar, 'venthub_returns', 'insert')
    expect(anahtarFarki(yukAnahtarlari(insert), HESAP_IADE_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    expect(insert?.yuk).toEqual({ user_id: 'u-1', order_id: 'o-1', reason: 'Hasarlı geldi', description: 'Fan kanadı kırık' })
    expect(yukAnahtarlari(insert)).not.toContain('status')
    expect(anahtarFarki(secilenKolonlar(insert), HESAP_IADE_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(insert?.tekil).toBe('single')
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('çağıran status, refund_amount, admin_notes, user_id, tenant_id göndermeye çalışsa da yüke GİRMEZ (iade durumu istemcide yazılmaz)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(IADE)) })
    const kotu = {
      ...GIRDI,
      status: 'refunded',
      refund_amount: 99999,
      admin_notes: 'onaylandı',
      approved_at: '2026-12-02T00:00:00Z',
      user_id: 'baska',
      tenant_id: 't-9',
    } as unknown as IadeTalebiGirdisi
    await iadeTalebiOlustur(db.istemci, kotu)
    const insert = bul(db.cagrilar, 'venthub_returns', 'insert')
    expect(yukAnahtarlari(insert).sort()).toEqual(['description', 'order_id', 'reason', 'user_id'])
    expect(yukDegeri(insert, 'user_id')).toBe('u-1')
  })

  it.each([
    ['verilmedi', undefined],
    ['boş dize', ''],
    ['yalnız boşluk', '   '],
  ])('açıklama %s: null yazılır', async (_ad, description) => {
    const db = sahteVeritabani({ yanit: sirali(basari(IADE)) })
    await iadeTalebiOlustur(db.istemci, description === undefined ? { order_id: 'o-1', reason: 'x' } : { order_id: 'o-1', reason: 'x', description })
    expect(yukDegeri(bul(db.cagrilar, 'venthub_returns', 'insert'), 'description')).toBeNull()
  })

  it.each([
    ['sipariş kimliği boş', { order_id: ' ' }],
    ['neden boş', { reason: '' }],
    ['neden yalnız boşluk', { reason: '  ' }],
  ])('zorunlu alan (%s): gecersiz_girdi; ağa ve oturuma çıkılmaz', async (_ad, ek) => {
    const db = sahteVeritabani()
    expect(await iadeTalebiOlustur(db.istemci, { ...GIRDI, ...ek })).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
    expect(db.oturum.cagri).toBe(0)
  })

  it('oturum yok → oturum_yok; INSERT reddi (RLS ya da istemci bekçisi 42501) → yetki_yok; satır dönmedi → veri_hatasi; ağ → ag_hatasi', async () => {
    const a = sahteVeritabani({ kullanici: null })
    expect(await iadeTalebiOlustur(a.istemci, GIRDI)).toEqual(HATA('oturum_yok'))
    expect(a.cagrilar).toHaveLength(0)
    expect(await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci, GIRDI)).toEqual(HATA('yetki_yok'))
    expect(await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci, GIRDI)).toEqual(HATA('veri_hatasi'))
    expect(await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, GIRDI)).toEqual(HATA('ag_hatasi'))
  })
})

describe('iade.ts · durum istemcide yazılmaz: yüzey yalnız okuma ve talep açma', () => {
  it('modül yalnız iki işlevi ve iki kolon listesini dışa aktarır: güncelleme, silme ya da durum işlevi YOK', () => {
    expect(Object.keys(iadeModulu).sort()).toEqual(['IADE_OKUNAN_KOLONLAR', 'IADE_YAZILAN_KOLONLAR', 'iadeTalebiOlustur', 'iadeleriListele'])
  })

  it('her işlevi koştuktan sonra kayıtlı çağrılar yalnız select ve insert: UPDATE/DELETE yok', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([IADE]), basari(IADE)) })
    await iadeleriListele(db.istemci)
    await iadeTalebiOlustur(db.istemci, GIRDI)
    expect([...new Set(db.cagrilar.map((k) => k.islem))].sort()).toEqual(['insert', 'select'])
  })

  it('sabotaj: iadeye UPDATE (durum), DELETE ya da status yazan INSERT denetçide KIRMIZI', () => {
    const kayit = (ek: Partial<CagriKaydi>): CagriKaydi => ({
      tablo: 'venthub_returns',
      islem: 'select',
      secim: 'id',
      yuk: undefined,
      suzgecler: [{ tur: 'eq', kolon: 'user_id', deger: KULLANICI }],
      siralar: [],
      tekil: undefined,
      ...ek,
    })
    expect(semaIhlalleri([kayit({ islem: 'update', secim: undefined, yuk: { status: 'approved' } })], YUZEYLER, KULLANICI)).toEqual([
      'venthub_returns.update: bu tablo güncellenmez',
      'venthub_returns.update: güncellenen dışı kolon status',
    ])
    expect(semaIhlalleri([kayit({ islem: 'delete', secim: undefined })], YUZEYLER, KULLANICI)).toEqual(['venthub_returns.delete: bu tablodan silinmez'])
    expect(semaIhlalleri([kayit({ islem: 'insert', secim: undefined, yuk: { user_id: 'u-1', status: 'refunded' } })], YUZEYLER, KULLANICI)).toEqual([
      'venthub_returns.insert: yazılan dışı kolon status',
    ])
  })
})

describe('iade.ts · mimari karar: üretim kodu kök src\'yi içe aktarmaz', () => {
  const yol = fileURLToPath(new URL('./iade.ts', import.meta.url))

  it('gerçek dosyada kök src içe aktarması yok; sabotajla KIRMIZI', () => {
    const kaynak = fs.readFileSync(yol, 'utf8')
    expect(kokIcAktarmalar(kaynak, yol)).toEqual([])
    expect(kokIcAktarmalar(`${kaynak}\nconst m = await import(\`../../../../src/lib/\${ad}\`)\n`, yol)).toEqual(['../../../../src/lib/${ad}'])
  })
})
