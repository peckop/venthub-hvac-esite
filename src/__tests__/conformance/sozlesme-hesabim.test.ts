// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

import { createAddress, deleteAddress, listAddresses, setDefaultAddress, updateAddress } from '@/lib/services/address.service'
import {
  createDataSubjectRequest,
  listDataSubjectRequests,
  REQUEST_STATUSES,
  REQUEST_TYPES,
} from '@/lib/services/dataSubjectRequest.service'
import {
  createInvoiceProfile,
  fetchDefaultInvoiceProfile,
  listInvoiceProfiles,
  setDefaultInvoiceProfile,
  updateInvoiceProfile,
} from '@/lib/services/invoice.service'
import { listInvoicesForOrder } from '@/lib/services/orderInvoice.service'
import { addProductToProject, createProject, listProjectItems, listUserProjects } from '@/lib/services/project.service'
import {
  anahtarFarki,
  HESAP_ADRES_GUNCELLENEN_KOLONLAR,
  HESAP_ADRES_OKUNAN_KOLONLAR,
  HESAP_ADRES_YAZILAN_KOLONLAR,
  HESAP_FATURA_OKUNAN_KOLONLAR,
  HESAP_FATURA_PROFILI_GUNCELLENEN_KOLONLAR,
  HESAP_FATURA_PROFILI_OKUNAN_KOLONLAR,
  HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR,
  HESAP_IADE_KALEM_OKUNAN_KOLONLAR,
  HESAP_IADE_KALEM_YAZILAN_KOLONLAR,
  HESAP_IADE_OKUNAN_KOLONLAR,
  HESAP_IADE_YAZILAN_KOLONLAR,
  HESAP_PROJE_KALEM_OKUNAN_KOLONLAR,
  HESAP_PROJE_KALEM_YAZILAN_KOLONLAR,
  HESAP_PROJE_OKUNAN_KOLONLAR,
  HESAP_PROJE_YAZILAN_KOLONLAR,
  HESAP_SIPARIS_SAHIPLIK_OKUNAN_KOLONLAR,
  HESAP_VERI_TALEBI_DURUMLARI,
  HESAP_VERI_TALEBI_OKUNAN_KOLONLAR,
  HESAP_VERI_TALEBI_TURLERI,
  HESAP_VERI_TALEBI_YAZILAN_KOLONLAR,
} from '@/lib/sozlesme/edgeSozlesmeleri'
import type { Database } from '@/types/database.types'

/**
 * INV-SOZLESME-HESABIM-1 · hesabım ekranları servis sözleşmesi, ESKİ AYAK (STS-7 PR-2, ALT-126 devamı, plan sözleşme 9).
 *
 * Yeni vitrinin hesabım servisleri (apps/site/lib/hesap/*) hangi kolonu okuyup yazacağını `edgeSozlesmeleri.ts` (4) HESABIM
 * bölümünden alır. Bu dosya o listeleri ESKİ kodun gerçek davranışına bağlar; yeni ayak her alanın yanında
 * `*.sozlesme.test.ts` olarak durur. İKİ BAĞ:
 *   (a) eski ekranların ve servislerin gerçekten okuduğu/yazdığı kolonlar = şema (kaynak metin okuması + eski servislerin
 *       çağrı izleyicisiyle koşturulması). Eski servisler `select('*')` kullandığı için OKUNAN liste, ekranın kodda
 *       dokunduğu alanlardan türetilir (ekran kaynağından `degisken.alan` erişimleri); açık select dizesi olan yerde
 *       (iade) dizenin kendisi karşılaştırılır.
 *   (b) şemadaki her kolon database.types.ts'te var: derleme anında `satisfies` ile, çalışma anında tip dosyasının metninden.
 * Beklenen kümeler kodun formülünden değil, eski ekranın kendisinden ya da elle yazılmış yasak listelerinden gelir.
 */

const KOK = path.resolve(__dirname, '../../..')
const oku = (goreli: string): string => fs.readFileSync(path.join(KOK, goreli), 'utf8')

const TEMIZ = { eksik: [], fazla: [] }

// ── (b) tip dosyasına bağ ─────────────────────────────────────────────────────────────────────

type Tablolar = Database['public']['Tables']
type SatirKolonu<T extends keyof Tablolar> = keyof Tablolar[T]['Row']
type EkleKolonu<T extends keyof Tablolar> = keyof Tablolar[T]['Insert']
type GuncelleKolonu<T extends keyof Tablolar> = keyof Tablolar[T]['Update']

/** Derleme anı bağı: bir kolon tablodan düşerse ya da yanlış yazılırsa tsc bu blokta KIRMIZI verir. */
const DERLEME_BAGI = [
  HESAP_ADRES_OKUNAN_KOLONLAR satisfies readonly SatirKolonu<'user_addresses'>[],
  HESAP_ADRES_YAZILAN_KOLONLAR satisfies readonly EkleKolonu<'user_addresses'>[],
  HESAP_ADRES_GUNCELLENEN_KOLONLAR satisfies readonly GuncelleKolonu<'user_addresses'>[],
  HESAP_FATURA_PROFILI_OKUNAN_KOLONLAR satisfies readonly SatirKolonu<'user_invoice_profiles'>[],
  HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR satisfies readonly EkleKolonu<'user_invoice_profiles'>[],
  HESAP_FATURA_PROFILI_GUNCELLENEN_KOLONLAR satisfies readonly GuncelleKolonu<'user_invoice_profiles'>[],
  HESAP_FATURA_OKUNAN_KOLONLAR satisfies readonly SatirKolonu<'order_invoices'>[],
  HESAP_SIPARIS_SAHIPLIK_OKUNAN_KOLONLAR satisfies readonly SatirKolonu<'venthub_orders'>[],
  HESAP_PROJE_OKUNAN_KOLONLAR satisfies readonly SatirKolonu<'user_projects'>[],
  HESAP_PROJE_YAZILAN_KOLONLAR satisfies readonly EkleKolonu<'user_projects'>[],
  HESAP_PROJE_KALEM_OKUNAN_KOLONLAR satisfies readonly SatirKolonu<'project_items'>[],
  HESAP_PROJE_KALEM_YAZILAN_KOLONLAR satisfies readonly EkleKolonu<'project_items'>[],
  HESAP_VERI_TALEBI_OKUNAN_KOLONLAR satisfies readonly SatirKolonu<'data_subject_requests'>[],
  HESAP_VERI_TALEBI_YAZILAN_KOLONLAR satisfies readonly EkleKolonu<'data_subject_requests'>[],
  HESAP_IADE_OKUNAN_KOLONLAR satisfies readonly SatirKolonu<'venthub_returns'>[],
  HESAP_IADE_YAZILAN_KOLONLAR satisfies readonly EkleKolonu<'venthub_returns'>[],
  HESAP_IADE_KALEM_YAZILAN_KOLONLAR satisfies readonly EkleKolonu<'venthub_returns'>[],
  HESAP_IADE_KALEM_OKUNAN_KOLONLAR satisfies readonly SatirKolonu<'venthub_returns'>[],
]

const TIPLER = oku('src/types/database.types.ts')

/** database.types.ts içinden bir tablonun Row/Insert/Update kolonları (CRLF güvenli). `zorunlu` = Insert'te `?` taşımayanlar. */
function tipKolonlari(tablo: string, blok: 'Row' | 'Insert' | 'Update'): { tum: string[]; zorunlu: string[] } {
  const tabloBasi = new RegExp(`\\r?\\n {6}${tablo}: \\{\\r?\\n`).exec(TIPLER)
  if (!tabloBasi) throw new Error(`database.types.ts içinde tablo yok: ${tablo}`)
  const govde = TIPLER.slice(tabloBasi.index + tabloBasi[0].length)
  const blokBasi = new RegExp(`^ {8}${blok}: \\{\\r?\\n`, 'm').exec(govde)
  if (!blokBasi) throw new Error(`${tablo} için ${blok} bloğu yok`)
  const icerik = govde.slice(blokBasi.index + blokBasi[0].length)
  const son = icerik.search(/^ {8}\}/m)
  const tum: string[] = []
  const zorunlu: string[] = []
  for (const satir of icerik.slice(0, son).split(/\r?\n/)) {
    const m = /^ {10}(\w+)(\?)?:/.exec(satir)
    if (!m || m[1] === undefined) continue
    tum.push(m[1])
    if (m[2] === undefined) zorunlu.push(m[1])
  }
  return { tum, zorunlu }
}

interface TabloSemasi {
  tablo: string
  okunan: readonly string[]
  yazilan?: readonly string[]
  guncellenen?: readonly string[]
}

const SEMALAR: TabloSemasi[] = [
  { tablo: 'user_addresses', okunan: HESAP_ADRES_OKUNAN_KOLONLAR, yazilan: HESAP_ADRES_YAZILAN_KOLONLAR, guncellenen: HESAP_ADRES_GUNCELLENEN_KOLONLAR },
  {
    tablo: 'user_invoice_profiles',
    okunan: HESAP_FATURA_PROFILI_OKUNAN_KOLONLAR,
    yazilan: HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR,
    guncellenen: HESAP_FATURA_PROFILI_GUNCELLENEN_KOLONLAR,
  },
  { tablo: 'order_invoices', okunan: HESAP_FATURA_OKUNAN_KOLONLAR },
  { tablo: 'venthub_orders', okunan: HESAP_SIPARIS_SAHIPLIK_OKUNAN_KOLONLAR },
  { tablo: 'user_projects', okunan: HESAP_PROJE_OKUNAN_KOLONLAR, yazilan: HESAP_PROJE_YAZILAN_KOLONLAR },
  { tablo: 'project_items', okunan: HESAP_PROJE_KALEM_OKUNAN_KOLONLAR, yazilan: HESAP_PROJE_KALEM_YAZILAN_KOLONLAR },
  { tablo: 'data_subject_requests', okunan: HESAP_VERI_TALEBI_OKUNAN_KOLONLAR, yazilan: HESAP_VERI_TALEBI_YAZILAN_KOLONLAR },
  { tablo: 'venthub_returns', okunan: HESAP_IADE_OKUNAN_KOLONLAR, yazilan: HESAP_IADE_YAZILAN_KOLONLAR },
]

describe('INV-SOZLESME-HESABIM-1 (b) · şemadaki her kolon database.types.ts tablosunda var', () => {
  it('derleme anı bağı kuruldu (bloğun kendisi tsc içindir)', () => {
    expect(DERLEME_BAGI).toHaveLength(18)
  })

  it('tip ayrıştırıcısı bilinen tabloyu doğru okur (elle yazılmış beklenti), olmayan tabloda fırlatır', () => {
    const adres = tipKolonlari('user_addresses', 'Row')
    expect(adres.tum).toContain('tenant_id')
    expect(adres.tum).toContain('is_default_shipping')
    expect(adres.tum).not.toContain('Row')
    // Insert'te yalnız bu beş kolon zorunlu (varsayılanı olmayan): ölçülmüş tip dosyası.
    expect([...tipKolonlari('user_addresses', 'Insert').zorunlu].sort()).toEqual(['address_line', 'address_type', 'city', 'district', 'user_id'])
    expect(() => tipKolonlari('olmayan_tablo', 'Row')).toThrow(/tablo yok/)
  })

  it.each(SEMALAR)('$tablo: okunan kolonlar Row tipinde var', ({ tablo, okunan }) => {
    const tipte = new Set(tipKolonlari(tablo, 'Row').tum)
    expect(okunan.filter((k) => !tipte.has(k))).toEqual([])
  })

  it.each(SEMALAR.filter((s) => s.yazilan !== undefined))('$tablo: yazılan kolonlar Insert tipinde var ve zorunlu kolonların hepsini kapsar', ({ tablo, yazilan }) => {
    const ekle = tipKolonlari(tablo, 'Insert')
    expect((yazilan ?? []).filter((k) => !ekle.tum.includes(k))).toEqual([])
    // Zorunlu kolonu yazmayan şema geçerli bir satır üretemez.
    expect(ekle.zorunlu.filter((k) => !(yazilan ?? []).includes(k))).toEqual([])
  })

  it.each(SEMALAR.filter((s) => s.guncellenen !== undefined))('$tablo: güncellenen kolonlar Update tipinde var', ({ tablo, guncellenen }) => {
    const tipte = new Set(tipKolonlari(tablo, 'Update').tum)
    expect((guncellenen ?? []).filter((k) => !tipte.has(k))).toEqual([])
  })

  it('hiçbir listede tekrar yok; güncellenen kolonlar yazılan kolonların alt kümesi', () => {
    for (const s of SEMALAR) {
      for (const liste of [s.okunan, s.yazilan ?? [], s.guncellenen ?? []]) expect(new Set(liste).size).toBe(liste.length)
      if (s.guncellenen) expect((s.guncellenen as readonly string[]).filter((k) => !(s.yazilan ?? []).includes(k))).toEqual([])
    }
  })

  it('sabotaj: şemaya tipte olmayan kolon eklenirse ya da zorunlu kolon düşerse ölçüt KIRMIZI', () => {
    const tipte = tipKolonlari('user_addresses', 'Row').tum
    expect(anahtarFarki(tipte, [...HESAP_ADRES_OKUNAN_KOLONLAR, 'olmayan_kolon']).eksik).toEqual(['olmayan_kolon'])
    const zorunlu = tipKolonlari('venthub_returns', 'Insert').zorunlu
    const eksikYazilan = HESAP_IADE_YAZILAN_KOLONLAR.filter((k) => k !== 'order_id')
    expect(zorunlu.filter((k) => !eksikYazilan.includes(k as never))).toEqual(['order_id'])
  })

  it('ELLE YASAK LİSTE: hesabım ekranı bu kolonları hiçbir tabloda okumaz ya da yazmaz', () => {
    const okunmaz: Record<string, string[]> = {
      user_addresses: ['tenant_id', 'user_id'],
      user_invoice_profiles: ['tenant_id', 'user_id'],
      order_invoices: ['issued_by', 'note'],
      venthub_orders: ['user_id', 'tenant_id', 'payment_token', 'payment_debug', 'customer_email', 'customer_phone'],
      data_subject_requests: ['applicant_email', 'handled_by', 'tenant_id', 'user_id', 'identity_verified_at'],
      venthub_returns: ['admin_notes', 'refund_amount', 'tenant_id', 'user_id'],
    }
    const yazilmaz: Record<string, string[]> = {
      user_addresses: ['tenant_id', 'id', 'created_at', 'updated_at'],
      user_invoice_profiles: ['tenant_id', 'id', 'created_at', 'updated_at'],
      user_projects: ['tenant_id', 'id', 'created_at', 'updated_at'],
      data_subject_requests: ['status', 'due_at', 'outcome', 'completed_at', 'identity_verified_at', 'handled_by', 'retained_data_note', 'received_at', 'tenant_id'],
      venthub_returns: ['status', 'refund_amount', 'admin_notes', 'approved_at', 'processed_at', 'completed_at', 'requested_at', 'tenant_id'],
    }
    for (const s of SEMALAR) {
      expect(s.okunan.filter((k) => (okunmaz[s.tablo] ?? []).includes(k))).toEqual([])
      const yazilanlar = [...(s.yazilan ?? []), ...(s.guncellenen ?? [])]
      expect(yazilanlar.filter((k) => (yazilmaz[s.tablo] ?? []).includes(k))).toEqual([])
    }
  })
})

// ── (a) eski kodun gerçek davranışı ───────────────────────────────────────────────────────────

/** Bir kaynak metinden yorumları sıyırır (CRLF güvenli; `https://` gibi iki nokta öncesi çift eğik çizgiye dokunmaz). */
const yorumsuz = (kaynak: string): string => kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?<!:)\/\/[^\r\n]*/g, '')

/**
 * `isaret` (sonu `{` olan çağrı başı) ile açılan nesne gösteriminin ÜST DÜZEY anahtarları. Bulunamazsa FIRLATIR:
 * sessizce boş küme dönmek, ekran yeniden adlandırılınca eşitlik testini yanlış yeşile çevirirdi.
 */
function ustDuzeyAnahtarlar(kaynak: string, isaret: string): string[] {
  const temiz = yorumsuz(kaynak)
  const bas = temiz.indexOf(isaret)
  if (bas < 0) throw new Error(`işaret bulunamadı: ${isaret}`)
  let derinlik = 1
  let parca = ''
  const parcalar: string[] = []
  for (const harf of temiz.slice(bas + isaret.length)) {
    if ('{(['.includes(harf)) derinlik += 1
    if ('})]'.includes(harf)) derinlik -= 1
    if (derinlik === 0) break
    if (harf === ',' && derinlik === 1) {
      parcalar.push(parca)
      parca = ''
    } else {
      parca += harf
    }
  }
  parcalar.push(parca)
  const anahtarlar: string[] = []
  for (const p of parcalar) {
    const m = /^\s*([A-Za-z_]\w*)\s*(?::|$)/.exec(p)
    if (m?.[1] !== undefined) anahtarlar.push(m[1])
  }
  if (anahtarlar.length === 0) throw new Error(`nesne boş okundu: ${isaret}`)
  return anahtarlar
}

/** Ekranın `degisken.alan` biçiminde dokunduğu alan adları (yinelenmeden, sıralı). */
function alanErisimleri(kaynak: string, degisken: string): string[] {
  const bulunan = new Set<string>()
  // Öncesinde harf, rakam, alt çizgi ya da nokta olmasın: `data.a.gizli` ve `xa.sahte` değişken erişimi DEĞİLDİR.
  for (const m of yorumsuz(kaynak).matchAll(new RegExp(`(?<![\\w.])${degisken}\\.([a-z_]+)\\b`, 'g'))) if (m[1] !== undefined) bulunan.add(m[1])
  return [...bulunan].sort()
}

// Sahte istemci: çağrıları kaydeder, hiçbir şey yazmaz. Eski servisler bununla gerçekten koşturulur.
interface Kayit {
  tablo: string
  islem: 'select' | 'insert' | 'update' | 'delete'
  secim: string | undefined
  yuk: unknown
}

class SahteSorgu implements PromiseLike<{ data: unknown; error: null }> {
  constructor(private readonly kayit: Kayit) {}
  select(secim?: string): this {
    this.kayit.secim = secim
    return this
  }
  insert(yuk: unknown): this {
    this.kayit.islem = 'insert'
    this.kayit.yuk = yuk
    return this
  }
  update(yuk: unknown): this {
    this.kayit.islem = 'update'
    this.kayit.yuk = yuk
    return this
  }
  delete(): this {
    this.kayit.islem = 'delete'
    return this
  }
  eq(): this {
    return this
  }
  match(): this {
    return this
  }
  order(): this {
    return this
  }
  limit(): this {
    return this
  }
  range(): this {
    return this
  }
  single(): Promise<{ data: unknown; error: null }> {
    return Promise.resolve({ data: { id: 'satir-1' }, error: null })
  }
  maybeSingle(): Promise<{ data: unknown; error: null }> {
    return this.single()
  }
  then<T1 = { data: unknown; error: null }, T2 = never>(
    ok?: ((d: { data: unknown; error: null }) => T1 | PromiseLike<T1>) | null,
    red?: ((n: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return Promise.resolve({ data: [] as unknown, error: null as null }).then(ok, red)
  }
}

function izleyici() {
  const kayitlar: Kayit[] = []
  const istemci = {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u-1', email: 'a@example.com' } }, error: null }) },
    from(tablo: string): SahteSorgu {
      const kayit: Kayit = { tablo, islem: 'select', secim: undefined, yuk: undefined }
      kayitlar.push(kayit)
      return new SahteSorgu(kayit)
    },
  } as unknown as SupabaseClient<Database>
  return { istemci, kayitlar }
}

/** `anahtarlar` ile dolu (değerleri 'x') bir nesne: ekranın verdiği alanların eski servise aynen girişi. */
const doldur = (anahtarlar: readonly string[]) => Object.fromEntries(anahtarlar.map((k) => [k, 'x']))
function yukAnahtarlari(kayit: Kayit | undefined): string[] {
  const yuk = kayit?.yuk
  return yuk !== null && typeof yuk === 'object' ? Object.keys(yuk) : []
}
const islemKaydi = (kayitlar: Kayit[], tablo: string, islem: Kayit['islem']) => kayitlar.find((k) => k.tablo === tablo && k.islem === islem)

describe('INV-SOZLESME-HESABIM-1 (a) · adres: eski ekran + eski servis = şema', () => {
  const SAYFA = oku('src/views/account/AccountAddressesPage.tsx')
  const sayfaOlustur = ustDuzeyAnahtarlar(SAYFA, 'createAddress(supabaseBrowserClient, {')
  const sayfaGuncelle = ustDuzeyAnahtarlar(SAYFA, 'updateAddress(supabaseBrowserClient, form.id, {')

  it('ekranın listede dokunduğu alanlar = OKUNAN (eski servis select(*) okur: tüm Row kolonları ekrana açıktır)', async () => {
    const { istemci, kayitlar } = izleyici()
    await listAddresses(istemci)
    expect(islemKaydi(kayitlar, 'user_addresses', 'select')?.secim).toBe('*')
    expect(anahtarFarki(alanErisimleri(SAYFA, 'a'), HESAP_ADRES_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
  })

  it('ekranın oluşturmada verdiği alanlar + servisin eklediği = YAZILAN (servis insert yükünün anahtarları)', async () => {
    const { istemci, kayitlar } = izleyici()
    await createAddress(istemci, doldur(sayfaOlustur) as never)
    expect(anahtarFarki(yukAnahtarlari(islemKaydi(kayitlar, 'user_addresses', 'insert')), HESAP_ADRES_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
  })

  it('servisin kendi eklediği alanlar (user_id, street_address, address_type) şemadadır: ekran az gönderse de dışarı sızmaz', async () => {
    const { istemci, kayitlar } = izleyici()
    await createAddress(istemci, { address_line: 'x', city: 'x', district: 'x' } as never)
    const yuk = yukAnahtarlari(islemKaydi(kayitlar, 'user_addresses', 'insert'))
    expect(anahtarFarki(yuk, ['address_line', 'city', 'district', 'user_id', 'street_address', 'address_type'])).toEqual(TEMIZ)
    expect(yuk.filter((k) => !HESAP_ADRES_YAZILAN_KOLONLAR.includes(k as never))).toEqual([])
  })

  it('ekranın güncellemede verdiği alanlar = GUNCELLENEN; eski servis yamaya fazladan alan eklemez', async () => {
    expect(anahtarFarki(sayfaGuncelle, HESAP_ADRES_GUNCELLENEN_KOLONLAR)).toEqual(TEMIZ)
    const { istemci, kayitlar } = izleyici()
    await updateAddress(istemci, 'a-1', doldur(sayfaGuncelle) as never)
    expect(anahtarFarki(yukAnahtarlari(islemKaydi(kayitlar, 'user_addresses', 'update')), HESAP_ADRES_GUNCELLENEN_KOLONLAR)).toEqual(TEMIZ)
  })

  it('varsayılan yap yalnız iki bayrağı yazar; ikisi de GUNCELLENEN içinde; silme yük taşımaz', async () => {
    const { istemci, kayitlar } = izleyici()
    await setDefaultAddress(istemci, 'shipping', 'a-1')
    await setDefaultAddress(istemci, 'billing', 'a-1')
    await deleteAddress(istemci, 'a-1')
    const yamalar = kayitlar.filter((k) => k.islem === 'update').flatMap((k) => yukAnahtarlari(k))
    expect([...new Set(yamalar)].sort()).toEqual(['is_default_billing', 'is_default_shipping'])
    expect(yamalar.filter((k) => !HESAP_ADRES_GUNCELLENEN_KOLONLAR.includes(k as never))).toEqual([])
    expect(islemKaydi(kayitlar, 'user_addresses', 'delete')?.yuk).toBeUndefined()
  })
})

describe('INV-SOZLESME-HESABIM-1 (a) · fatura profili: eski ekran + eski servis = şema', () => {
  const SAYFA = oku('src/views/account/AccountInvoicesPage.tsx')
  const sayfaYuk = ustDuzeyAnahtarlar(SAYFA, 'const payload = {')

  it('ekranın dokunduğu alanlar = OKUNAN; servis select(*) okur', async () => {
    const { istemci, kayitlar } = izleyici()
    await listInvoiceProfiles(istemci)
    await fetchDefaultInvoiceProfile(istemci)
    expect(kayitlar.filter((k) => k.islem === 'select').map((k) => k.secim)).toEqual(['*', '*'])
    // BİLİNÇLİ FARK (STS-27 güvenlik incelemesi b): yeni ekran düzenlemede KAYITLI ülke kodunu gösterir, bu yüzden `country` ortak
    // OKUNAN listededir. Eski ekran `country`yi hiç okumaz (oluştururken ve güncellerken yükte 'TR' sabit yazar): fark yalnız bu kolondur.
    expect(anahtarFarki(alanErisimleri(SAYFA, 'p'), HESAP_FATURA_PROFILI_OKUNAN_KOLONLAR)).toEqual({ eksik: ['country'], fazla: [] })
    expect(sayfaYuk).toContain('country')
  })

  it('oluşturma: ekran yükü = YAZILAN (user_id dahil: ekran ve servis user_id yazar)', async () => {
    expect(anahtarFarki(sayfaYuk, HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    const { istemci, kayitlar } = izleyici()
    await createInvoiceProfile(istemci, doldur(sayfaYuk) as never)
    expect(anahtarFarki(yukAnahtarlari(islemKaydi(kayitlar, 'user_invoice_profiles', 'insert')), HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
  })

  it('güncelleme: eski ekran AYNI yükü (user_id dahil) yamaya da verir; yeni şema user_id\'yi yamadan çıkarır (bilinçli fark)', async () => {
    const { istemci, kayitlar } = izleyici()
    await updateInvoiceProfile(istemci, 'p-1', doldur(sayfaYuk) as never)
    const eskiYama = yukAnahtarlari(islemKaydi(kayitlar, 'user_invoice_profiles', 'update'))
    expect(anahtarFarki(eskiYama, HESAP_FATURA_PROFILI_GUNCELLENEN_KOLONLAR)).toEqual({ eksik: [], fazla: ['user_id'] })
  })

  it('varsayılan yap yalnız is_default yazar (GUNCELLENEN içinde)', async () => {
    const { istemci, kayitlar } = izleyici()
    await setDefaultInvoiceProfile(istemci, 'p-1')
    const yamalar = [...new Set(kayitlar.filter((k) => k.islem === 'update').flatMap((k) => yukAnahtarlari(k)))]
    expect(yamalar).toEqual(['is_default'])
    expect(HESAP_FATURA_PROFILI_GUNCELLENEN_KOLONLAR).toContain('is_default')
  })
})

describe('INV-SOZLESME-HESABIM-1 (a) · fatura (order_invoices): müşteri okuma yüzeyi', () => {
  it('eski servis select(*) okur; hesabım yüzeyi yönetici ve iç kolonları (issued_by, note) HARİÇ bir alt kümedir', async () => {
    const { istemci, kayitlar } = izleyici()
    await listInvoicesForOrder(istemci, 'o-1')
    expect(islemKaydi(kayitlar, 'order_invoices', 'select')?.secim).toBe('*')
    expect([...HESAP_FATURA_OKUNAN_KOLONLAR].sort()).toEqual(['id', 'invoice_date', 'invoice_no', 'invoice_type', 'order_id'])
  })

  it('sipariş sahipliği okuması (venthub_orders): yeni servis fatura sorgusundan önce yalnız `id` okur; eski iade ekranı aynı tabloyu `id` dahil ve user_id süzgeciyle zaten okuyor', () => {
    // GEREKÇE (güvenlik bulgusu D1): order_invoices'ta kullanıcı kolonu yok; çağıranın verdiği sipariş kimliğinin oturum
    // kullanıcısına ait olduğu AYRI bir okumayla doğrulanır. Şemaya yalnız bu okuma girer: tek kolon, yazma yok.
    expect([...HESAP_SIPARIS_SAHIPLIK_OKUNAN_KOLONLAR]).toEqual(['id'])
    const sayfa = yorumsuz(oku('src/views/account/AccountReturnsPage.tsx'))
    const ilkOkuma = /\.from\('venthub_orders'\)\s*\.select\('([^']+)'\)\s*\.eq\('user_id'/.exec(sayfa)?.[1]
    expect(ilkOkuma).toBeDefined()
    expect((ilkOkuma ?? '').split(',').map((k) => k.trim())).toContain('id')
  })

  it('ÖLÇÜLEN DURUM: order_invoices üzerinde müşteri SELECT politikası YOK (yalnız yönetici okur); politika eklenirse bu test ve şema birlikte güncellenir', () => {
    const dizin = path.join(KOK, 'supabase/migrations')
    const politikalar = new Set<string>()
    for (const dosya of fs.readdirSync(dizin).filter((d) => d.endsWith('.sql'))) {
      const metin = fs.readFileSync(path.join(dizin, dosya), 'utf8')
      if (!/order_invoices/i.test(metin)) continue
      for (const m of metin.matchAll(/create\s+policy\s+"?(\w+)"?\s+on\s+public\.order_invoices/gi)) if (m[1] !== undefined) politikalar.add(m[1])
    }
    expect([...politikalar].sort()).toEqual(['order_invoices_admin_insert', 'order_invoices_admin_select'])
    const kurucu = oku('supabase/migrations/20260820090000_order_invoices.sql')
    expect(kurucu).toMatch(/order_invoices_admin_select[\s\S]*?FOR SELECT USING \(public\.is_admin_user\(\)\)/)
  })
})

describe('INV-SOZLESME-HESABIM-1 (a) · proje: eski ekran + eski servis = şema', () => {
  const SAYFA = oku('src/views/account/ProjectsPage.tsx')
  const SAGLAYICI = oku('src/contexts/ProjectProvider.tsx')

  it('proje ekranının dokunduğu alanlar = PROJE OKUNAN; kalem ekranınınki = KALEM OKUNAN (join alanı product kolon değil)', async () => {
    const { istemci, kayitlar } = izleyici()
    await listUserProjects(istemci)
    expect(islemKaydi(kayitlar, 'user_projects', 'select')?.secim).toBe('*')
    expect(anahtarFarki(alanErisimleri(SAYFA, 'p'), HESAP_PROJE_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    const kalemAlanlari = alanErisimleri(SAYFA, 'item').filter((a) => a !== 'product')
    expect(anahtarFarki(kalemAlanlari, HESAP_PROJE_KALEM_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
  })

  it('proje oluşturma: sağlayıcının verdiği alanlar = PROJE YAZILAN; eski servis yükü aynen yazar', async () => {
    const verilen = ustDuzeyAnahtarlar(SAGLAYICI, 'createProject(supabase, {')
    expect(anahtarFarki(verilen, HESAP_PROJE_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    const { istemci, kayitlar } = izleyici()
    await createProject(istemci, doldur(verilen) as never)
    expect(anahtarFarki(yukAnahtarlari(islemKaydi(kayitlar, 'user_projects', 'insert')), HESAP_PROJE_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
  })

  it('ürün ekleme: eski servis kalem yükü = KALEM YAZILAN; kalem listesi gömülü ürünle (*, product) okur', async () => {
    const { istemci, kayitlar } = izleyici()
    await addProductToProject(istemci, 'pr-1', 'u-1', 2)
    await listProjectItems(istemci, 'pr-1')
    expect(anahtarFarki(yukAnahtarlari(islemKaydi(kayitlar, 'project_items', 'insert')), HESAP_PROJE_KALEM_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    expect(islemKaydi(kayitlar, 'project_items', 'select')?.secim).toMatch(/^\*, product:products\(/)
  })
})

describe('INV-SOZLESME-HESABIM-1 (a) · veri talebi (KVKK): eski ekran + eski servis = şema', () => {
  const SAYFA = oku('src/views/account/DataRequestsPage.tsx')
  const DUE = oku('src/lib/kvkk/dueState.ts')

  it('ekranın satırda dokunduğu alanlar + süre hesabının girdisi (DueStateInput) = OKUNAN', async () => {
    const { istemci, kayitlar } = izleyici()
    await listDataSubjectRequests(istemci)
    expect(islemKaydi(kayitlar, 'data_subject_requests', 'select')?.secim).toBe('*')
    const due = /export interface DueStateInput \{([\s\S]*?)\}/.exec(DUE)?.[1] ?? ''
    const dueAlanlari = [...due.matchAll(/^\s*(\w+):/gm)].map((m) => m[1] ?? '')
    expect(dueAlanlari.sort()).toEqual(['completed_at', 'due_at', 'status'])
    expect(anahtarFarki([...alanErisimleri(SAYFA, 'r'), ...dueAlanlari], HESAP_VERI_TALEBI_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
  })

  it('ekranın talep açarken verdiği alanlar = YAZILAN (applicant_email, request_type, user_id)', () => {
    expect(anahtarFarki(ustDuzeyAnahtarlar(SAYFA, 'createDataSubjectRequest(supabaseBrowserClient, {'), HESAP_VERI_TALEBI_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
  })

  it('eski servis insert yükü şemayı AŞAR yalnız identity_verified_at ile ve onu null yollar (DB with check null ister)', async () => {
    const { istemci, kayitlar } = izleyici()
    await createDataSubjectRequest(istemci, { applicant_email: 'a@example.com', request_type: 'access', user_id: 'u-1' })
    const insert = islemKaydi(kayitlar, 'data_subject_requests', 'insert')
    expect(anahtarFarki(yukAnahtarlari(insert), HESAP_VERI_TALEBI_YAZILAN_KOLONLAR)).toEqual({ eksik: [], fazla: ['identity_verified_at'] })
    expect(Reflect.get(insert?.yuk as object, 'identity_verified_at')).toBeNull()
  })

  it('tür ve durum sözlüğü = eski servis sabitleri (DB CHECK kopyası)', () => {
    expect(anahtarFarki(HESAP_VERI_TALEBI_TURLERI, REQUEST_TYPES)).toEqual(TEMIZ)
    expect(anahtarFarki(HESAP_VERI_TALEBI_DURUMLARI, REQUEST_STATUSES)).toEqual(TEMIZ)
  })

  it('DB DEĞER KAPISI: şemadaki yazılan kolonlar müşteri INSERT politikasının sabitlediği süreç alanlarını İÇERMEZ', () => {
    const politika = oku('supabase/migrations/20261103160000_alt142_perf_advisor_politika_dizin.sql')
    const blok = /create policy p_dsr_insert on public\.data_subject_requests([\s\S]*?);\s*\r?\n/i.exec(politika)?.[1] ?? ''
    expect(blok).not.toBe('')
    const sabitlenen = [...blok.matchAll(/\b(user_id|applicant_email|status|due_at|outcome|completed_at|identity_verified_at|handled_by|retained_data_note)\s*(?:=|is\b)/g)].map((m) => m[1] ?? '')
    const surec = ['status', 'due_at', 'outcome', 'completed_at', 'identity_verified_at', 'handled_by', 'retained_data_note']
    for (const alan of surec) expect(sabitlenen).toContain(alan)
    expect(HESAP_VERI_TALEBI_YAZILAN_KOLONLAR.filter((k) => surec.includes(k))).toEqual([])
    // Kimliğe bağlı iki alan (user_id, applicant_email) politikada oturumdan eşitlenir; yalnız request_type serbesttir.
    expect(blok).toMatch(/applicant_email = \(select auth\.jwt\(\) ->> 'email'\)/)
    expect(blok).toMatch(/user_id = \(select auth\.uid\(\)\)/)
  })
})

describe('INV-SOZLESME-HESABIM-1 (a) · iade: müşteri yalnız okur ve talep açar', () => {
  const SAYFA = oku('src/views/account/AccountReturnsPage.tsx')

  it('ekranın iki select dizesi de = OKUNAN (açık kolon listesi)', () => {
    const dizeler = [...yorumsuz(SAYFA).matchAll(/\.from\('venthub_returns'\)\s*\.select\('([^']+)'\)/g)].map((m) => m[1] ?? '')
    expect(dizeler.length).toBeGreaterThanOrEqual(2)
    for (const dize of dizeler) expect(anahtarFarki(dize.split(',').map((k) => k.trim()), HESAP_IADE_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
  })

  it('ekranın talep yükü = YAZILAN (order_id, user_id, reason, description); durum ekranda yazılmaz', () => {
    expect(anahtarFarki(ustDuzeyAnahtarlar(SAYFA, 'const payload = {'), HESAP_IADE_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    expect(HESAP_IADE_YAZILAN_KOLONLAR).not.toContain('status')
  })

  it('DB KAPISI: istemcinin yazamayacağı yönetici alanları (iade_istemci_kayit_bekcisi) şemada YOK; istemci UPDATE edemez', () => {
    const bekci = oku('supabase/migrations/20260927162755_rec355_siparis_kolon_bekcisi.sql')
    const fonksiyon = /create or replace function public\.iade_istemci_kayit_bekcisi\(\)([\s\S]*?)\$\$;/i.exec(bekci)?.[1] ?? ''
    expect(fonksiyon).not.toBe('')
    const yasak = [...fonksiyon.matchAll(/new\.(\w+)\s+is\b/g)].map((m) => m[1] ?? '')
    expect([...new Set(yasak)].sort()).toEqual(['admin_notes', 'approved_at', 'completed_at', 'processed_at', 'refund_amount', 'status'])
    expect(HESAP_IADE_YAZILAN_KOLONLAR.filter((k) => yasak.includes(k))).toEqual([])
    expect(fonksiyon).toMatch(/tg_op = 'UPDATE'/)
  })
})

describe('INV-SOZLESME-HESABIM-1 · ayıklayıcı yardımcıların kendi sabotajı', () => {
  it('ustDuzeyAnahtarlar: yorum, iç içe nesne, kısayol anahtar ve koşullu ifade doğru okunur; işaret yoksa FIRLATIR', () => {
    const kaynak = "foo({ a: 1, // yorum, b: 2\n  b: x ? { c: 1, d: 2 } : null, e,\n  f: [1, 2], })"
    expect(ustDuzeyAnahtarlar(kaynak, 'foo({')).toEqual(['a', 'b', 'e', 'f'])
    expect(() => ustDuzeyAnahtarlar(kaynak, 'bar({')).toThrow(/işaret bulunamadı/)
  })

  it('alanErisimleri: yalnız değişken öneki sayılır (veriyi, a.b.c zincirinin ilk halkası)', () => {
    expect(alanErisimleri('a.id a.label data.a.gizli xa.sahte', 'a')).toEqual(['id', 'label'])
  })
})
