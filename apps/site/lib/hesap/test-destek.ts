import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'

/**
 * Hesabım servis testlerinin sahte Supabase istemcisi: ÇAĞRI İZLEYİCİ (STS-7 PR-2). YALNIZ testler içe alır; üretim kodu almaz
 * (mimari-bekci.test.ts bunu ölçer).
 *
 * Neden izleyici: bu testler "hangi satırlar döndü"den çok "servis tabloya NE söyledi"yi ölçer: hangi kolonlar seçildi,
 * hangi anahtarlar yazıldı, hangi süzgeçler kondu, hangi işlem hiç çağrılmadı. Yanıtı test üretir (`yanit`); izleyici
 * hiçbir şeyi kendiliğinden doğru yapmaz, RLS taklit ETMEZ. `select('*')` BU SAHTEDE FIRLATIR: hesabım servisleri yıldız
 * kullanmaz (iç kolonlar istemciye gitmesin), kaçak olursa test düşer.
 */

export interface SahteHata {
  message: string
  code?: string
  details?: string
}

export interface SahteYanit {
  data: unknown
  /** `select(..., { count: 'exact' })` yanıtının toplam satır sayısı. */
  count?: number | null
  error: SahteHata | null
  /** 0 = istek hiç yanıt almadı (postgrest-js ağ hatasını böyle bildirir). */
  status?: number
}

export interface CagriKaydi {
  /** Tablo adı; `rpc` çağrısında FONKSİYON adı. */
  tablo: string
  islem: 'select' | 'insert' | 'update' | 'delete' | 'rpc'
  /** `select(...)` argümanı; insert/update/delete sonrası çağrılan select de buraya düşer (geri dönüş kolonları). */
  secim: string | undefined
  /** insert/update yükü; `rpc` çağrısında fonksiyona verilen bağımsız değişken nesnesi (verilmediyse undefined). */
  yuk: unknown
  suzgecler: Array<{ tur: 'eq' | 'neq' | 'in'; kolon: string; deger: unknown }>
  siralar: Array<{ kolon: string; artan: boolean }>
  tekil: 'single' | 'maybeSingle' | undefined
  limit?: number
  /** `select(..., { count })` ile istenen sayım türü. */
  sayim?: string
}

export interface SahteSecenek {
  /** Oturum kullanıcısı; `null` = oturum yok. Varsayılan: `{ id: 'u-1', email: 'ayse@example.com' }`. */
  kullanici?: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null
  /** getUser bu hatayla döner (kullanıcı verilmez). */
  oturumHatasi?: { name: string; message: string }
  /** getUser fırlatır (ağ istisnası). */
  oturumFirlat?: boolean
  /** Her tablo çağrısının yanıtı. Verilmezse boş başarı (liste: [], tekil: null). Fırlatırsa çağrı reddedilir. */
  yanit?: (kayit: CagriKaydi) => SahteYanit
}

/** Sahtenin tipsiz yüzü: izleyicinin kendi sınaması, tiplenmiş istemcinin zorunlu alanlarına takılmadan zincir kurar. */
export interface SahteIstemci {
  from(tablo: string): SahteSorgu
  /** `rpc(ad, args)`: kayda `islem: 'rpc'`, `tablo: ad` ve `yuk: args` düşer; yanıtı `yanit` üretir (tablolarla aynı). */
  rpc(ad: string, args?: unknown): SahteSorgu
  auth: { getUser(): Promise<unknown> }
}

export interface SahteVeritabani {
  /** Servislere verilen tiplenmiş görünüm. */
  istemci: SupabaseClient<Database>
  /** Aynı nesnenin tipsiz görünümü (yalnız izleyici testleri için). */
  ham: SahteIstemci
  cagrilar: CagriKaydi[]
  oturum: { cagri: number }
}

class SahteSorgu implements PromiseLike<SahteYanit> {
  constructor(
    private readonly kayit: CagriKaydi,
    private readonly yanitUret: (kayit: CagriKaydi) => SahteYanit,
  ) {}

  select(secim?: string, secenek?: { count?: string }): this {
    if (secim === undefined || secim.trim() === '' || secim.trim() === '*') {
      throw new Error('select(*) yasak: hesabım servisleri açık kolon listesiyle seçer')
    }
    this.kayit.secim = secim
    if (secenek?.count !== undefined) this.kayit.sayim = secenek.count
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

  eq(kolon: string, deger: unknown): this {
    this.kayit.suzgecler.push({ tur: 'eq', kolon, deger })
    return this
  }

  neq(kolon: string, deger: unknown): this {
    this.kayit.suzgecler.push({ tur: 'neq', kolon, deger })
    return this
  }

  /** `in(kolon, [..])`: değer, verilen dizinin KOPYASIDIR (çağıran diziyi sonradan değiştirse kayıt bozulmaz). */
  in(kolon: string, degerler: readonly unknown[]): this {
    this.kayit.suzgecler.push({ tur: 'in', kolon, deger: [...degerler] })
    return this
  }

  /** `match({a: 1, b: 2})` iki `eq` süzgecine açılır. */
  match(kosullar: Readonly<Record<string, unknown>>): this {
    for (const [kolon, deger] of Object.entries(kosullar)) this.kayit.suzgecler.push({ tur: 'eq', kolon, deger })
    return this
  }

  order(kolon: string, secenek?: { ascending?: boolean }): this {
    this.kayit.siralar.push({ kolon, artan: secenek?.ascending ?? true })
    return this
  }

  limit(sayi: number): this {
    this.kayit.limit = sayi
    return this
  }

  single(): this {
    this.kayit.tekil = 'single'
    return this
  }

  maybeSingle(): this {
    this.kayit.tekil = 'maybeSingle'
    return this
  }

  then<T1 = SahteYanit, T2 = never>(
    ok?: ((deger: SahteYanit) => T1 | PromiseLike<T1>) | null,
    red?: ((neden: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return Promise.resolve()
      .then(() => this.yanitUret(this.kayit))
      .then(ok, red)
  }
}

export function sahteVeritabani(secenek: SahteSecenek = {}): SahteVeritabani {
  const cagrilar: CagriKaydi[] = []
  const oturum = { cagri: 0 }
  const kullanici = secenek.kullanici === undefined ? { id: 'u-1', email: 'ayse@example.com' } : secenek.kullanici
  const varsayilanYanit = (kayit: CagriKaydi): SahteYanit => ({ data: kayit.tekil === undefined ? [] : null, error: null, status: 200 })
  const yanitUret = secenek.yanit ?? varsayilanYanit

  const sahte: SahteIstemci = {
    auth: {
      getUser: (): Promise<unknown> => {
        oturum.cagri += 1
        if (secenek.oturumFirlat === true) return Promise.reject(new Error('Failed to fetch'))
        if (secenek.oturumHatasi !== undefined) return Promise.resolve({ data: { user: null }, error: secenek.oturumHatasi })
        return Promise.resolve({ data: { user: kullanici }, error: null })
      },
    },
    from(tablo: string): SahteSorgu {
      const kayit: CagriKaydi = { tablo, islem: 'select', secim: undefined, yuk: undefined, suzgecler: [], siralar: [], tekil: undefined }
      cagrilar.push(kayit)
      return new SahteSorgu(kayit, yanitUret)
    },
    rpc(ad: string, args?: unknown): SahteSorgu {
      const kayit: CagriKaydi = { tablo: ad, islem: 'rpc', secim: undefined, yuk: args, suzgecler: [], siralar: [], tekil: undefined }
      cagrilar.push(kayit)
      return new SahteSorgu(kayit, yanitUret)
    },
  }
  return { istemci: sahte as unknown as SupabaseClient<Database>, ham: sahte, cagrilar, oturum }
}

// ── yanıt kurucuları ─────────────────────────────────────────────────────────────────────────────

/** Başarılı yanıt. */
export const basari = (data: unknown): SahteYanit => ({ data, error: null, status: 200 })

/** Veritabanı hatası; mesaj KİŞİSEL VERİ taşır (sızıntı testleri bunu sonuçta arar). */
export const SIZINTI_METNI = 'ayse@example.com u-1 ECONNREFUSED 10.0.0.5'
export const dbHatasi = (code: string, status = 400, mesaj: string = SIZINTI_METNI): SahteYanit => ({
  data: null,
  error: { message: mesaj, code, details: SIZINTI_METNI },
  status,
})

/** PostgREST'in check_violation yanıtı: ileti tablo ve kısıt adı taşır, `details` kişisel veri taşır (SIZINTI_METNI). */
export const kisitYaniti = (kisitAdi: string): SahteYanit =>
  dbHatasi('23514', 400, `new row for relation "user_invoice_profiles" violates check constraint "${kisitAdi}"`)

/** Postgrest'in ağ hatasını bildirdiği biçim: durum 0, kodsuz. */
export const agYaniti = (): SahteYanit => ({ data: null, error: { message: `TypeError: ${SIZINTI_METNI}`, code: '' }, status: 0 })

/**
 * Çağrı sırasına göre yanıt: n'inci tablo çağrısı n'inci yanıtı alır. Fazladan çağrı BELİRGİN biçimde hata yanıtı alır
 * (beklenmeyen sorgu sessizce boş başarıya dönmesin).
 */
export function sirali(...yanitlar: SahteYanit[]): (kayit: CagriKaydi) => SahteYanit {
  let sira = 0
  return () => {
    const yanit = yanitlar[sira]
    sira += 1
    return yanit ?? { data: null, error: { message: 'beklenmeyen fazladan çağrı', code: 'TEST_BEKLENMEYEN' }, status: 500 }
  }
}

// ── çağrı kaydı yardımcıları ve şema ihlali denetçisi ──────────────────────────────────────────────

export const bul = (cagrilar: readonly CagriKaydi[], tablo: string, islem: CagriKaydi['islem']): CagriKaydi | undefined =>
  cagrilar.find((k) => k.tablo === tablo && k.islem === islem)

export const bulHepsi = (cagrilar: readonly CagriKaydi[], tablo: string, islem: CagriKaydi['islem']): CagriKaydi[] =>
  cagrilar.filter((k) => k.tablo === tablo && k.islem === islem)

/** `select(...)` dizgisinin kolonları (boşluksuz, sıralı olarak yazıldığı gibi). */
export const secilenKolonlar = (kayit: CagriKaydi | undefined): string[] => (kayit?.secim === undefined ? [] : kayit.secim.split(','))

/** insert/update yükünün anahtarları. */
export function yukAnahtarlari(kayit: CagriKaydi | undefined): string[] {
  const yuk = kayit?.yuk
  return yuk !== null && typeof yuk === 'object' ? Object.keys(yuk) : []
}

/** insert/update yükünde bir kolonun değeri (yük yoksa ya da kolon yoksa undefined). */
export function yukDegeri(kayit: CagriKaydi | undefined, kolon: string): unknown {
  const yuk = kayit?.yuk
  return yuk !== null && typeof yuk === 'object' ? Reflect.get(yuk, kolon) : undefined
}

/** Bir tablonun sözleşmedeki yüzeyi. `yazilan`/`guncellenen`/`silinebilir` yoksa o işlem YASAKTIR (ihlal sayılır). */
export interface TabloYuzeyi {
  okunan: readonly string[]
  yazilan?: readonly string[]
  guncellenen?: readonly string[]
  silinebilir?: boolean
  /** true ise insert dışındaki her çağrıda `eq('user_id', <oturum kullanıcısı>)` süzgeci ŞARTTIR (kural 12). */
  kullaniciSuzgeci: boolean
}

/**
 * Kaydedilmiş çağrıların sözleşme ihlalleri (boş dizi = temiz): tablo dışı erişim, okunan dışı kolon, yazılan/güncellenen
 * dışı anahtar, izinsiz işlem türü (ör. iadede UPDATE/DELETE), eksik kullanıcı süzgeci.
 */
export function semaIhlalleri(cagrilar: readonly CagriKaydi[], yuzeyler: Readonly<Record<string, TabloYuzeyi>>, kullaniciId: string): string[] {
  const ihlaller: string[] = []
  for (const kayit of cagrilar) {
    const yuzey = yuzeyler[kayit.tablo]
    if (yuzey === undefined) {
      ihlaller.push(`tablo dışı: ${kayit.tablo}`)
      continue
    }
    const etiket = `${kayit.tablo}.${kayit.islem}`
    for (const kolon of secilenKolonlar(kayit)) if (!yuzey.okunan.includes(kolon)) ihlaller.push(`${etiket}: okunan dışı kolon ${kolon}`)
    const yukKolonlari = yukAnahtarlari(kayit)
    if (kayit.islem === 'insert') {
      if (yuzey.yazilan === undefined) ihlaller.push(`${etiket}: bu tabloya yazılmaz`)
      for (const kolon of yukKolonlari) if (!(yuzey.yazilan ?? []).includes(kolon)) ihlaller.push(`${etiket}: yazılan dışı kolon ${kolon}`)
    }
    if (kayit.islem === 'update') {
      if (yuzey.guncellenen === undefined) ihlaller.push(`${etiket}: bu tablo güncellenmez`)
      for (const kolon of yukKolonlari) if (!(yuzey.guncellenen ?? []).includes(kolon)) ihlaller.push(`${etiket}: güncellenen dışı kolon ${kolon}`)
    }
    if (kayit.islem === 'delete' && yuzey.silinebilir !== true) ihlaller.push(`${etiket}: bu tablodan silinmez`)
    if (kayit.islem !== 'insert' && yuzey.kullaniciSuzgeci) {
      const suzgecVar = kayit.suzgecler.some((s) => s.tur === 'eq' && s.kolon === 'user_id' && s.deger === kullaniciId)
      if (!suzgecVar) ihlaller.push(`${etiket}: user_id süzgeci yok`)
    }
  }
  return ihlaller
}

// ── database.types.ts okuyucusu (kolon kümeleri) ────────────────────────────────────────────────

let tipMetni: string | undefined

/** `src/types/database.types.ts` içinden bir tablonun Row/Insert/Update kolonları (CRLF güvenli). Tablo yoksa fırlatır. */
export function tipKolonlari(tablo: string, blok: 'Row' | 'Insert' | 'Update'): string[] {
  tipMetni ??= fs.readFileSync(fileURLToPath(new URL('../../../../src/types/database.types.ts', import.meta.url)), 'utf8')
  const tabloBasi = new RegExp(`\\r?\\n {6}${tablo}: \\{\\r?\\n`).exec(tipMetni)
  if (!tabloBasi) throw new Error(`database.types.ts içinde tablo yok: ${tablo}`)
  const govde = tipMetni.slice(tabloBasi.index + tabloBasi[0].length)
  const blokBasi = new RegExp(`^ {8}${blok}: \\{\\r?\\n`, 'm').exec(govde)
  if (!blokBasi) throw new Error(`${tablo} için ${blok} bloğu yok`)
  const icerik = govde.slice(blokBasi.index + blokBasi[0].length)
  const kolonlar: string[] = []
  for (const satir of icerik.slice(0, icerik.search(/^ {8}\}/m)).split(/\r?\n/)) {
    const eslesme = /^ {10}(\w+)\??:/.exec(satir)
    if (eslesme?.[1] !== undefined) kolonlar.push(eslesme[1])
  }
  return kolonlar
}
