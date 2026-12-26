import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'

/**
 * Panel ÖLÇÜM YOLU sahte Supabase istemcisi (TSR-257 ikinci PR, dilim 1). Amaç: kurulu panel ekranlarının OKUMA katmanları (`lib/panel` altındaki `okuma.ts` dosyaları),
 * canlı veritabanına dokunmadan sabit örnek veriyle çalışsın. SALT OKUNURDUR: ağ yok, ortam değişkeni ve çerez okumaz, yazma açık hatayla reddedilir.
 * Hesabım'ın sahte istemcisinden (`lib/hesap-olcum`) ayrıdır: panel okumaları `range`, `ilike`, `or`, `getClaims` ve nesne dönen RPC'ler ister.
 * Desteklenen zincir: select(kolonlar, {count}), eq, neq, in, ilike, or (eq, neq, ilike, in, is.null), order({ascending}), range, limit, maybeSingle, single.
 * Desteklenmeyen süzgeç sessizce yok sayılmaz: sorgu `OLCUM_DESTEKLENMEYEN` hatasıyla biter (ölçümde yanlış çizim yerine görünür hata).
 */

export type PanelHucre = string | number | boolean | null | readonly PanelHucre[] | { readonly [anahtar: string]: PanelHucre }
export type PanelSatir = Readonly<Record<string, PanelHucre>>

export interface PanelOlcumVerisi {
  /** Doğrulanmış oturum: `sub` ve belirteçteki `app_metadata` (kiracı kimliği buradan okunur, kural 12). */
  readonly kullanici: { readonly id: string; readonly eposta: string; readonly kiraciId: string }
  readonly tablolar: Readonly<Record<string, readonly PanelSatir[]>>
  /**
   * RPC yanıtları: fonksiyon adı → olduğu gibi döner (jsonb nesne, dizi ya da değer). Değer bir FONKSİYON ise argüman nesnesiyle çağrılır ve dönüşü yanıt olur
   * (arama, süzgeç, sayfalama gibi argümana bağlı RPC'ler için); değilse argüman yok sayılır. Kayıtsız ad hata verir.
   */
  readonly rpcler: Readonly<Record<string, unknown>>
}

interface SahteHata {
  message: string
  code: string
}

interface SahteSonuc {
  data: unknown
  count?: number
  error: SahteHata | null
  status: number
}

type Suzgec = (satir: PanelSatir) => boolean

const SALT_OKUNUR: SahteHata = { message: 'ölçüm ortamı salt okunur', code: 'OLCUM_SALT_OKUNUR' }
const DESTEKLENMEYEN: SahteHata = { message: 'ölçüm ortamı bu süzgeci desteklemiyor', code: 'OLCUM_DESTEKLENMEYEN' }

class DesteklenmeyenSuzgec extends Error {}

/** `ilike` deseni → düzenli ifade (`%` herhangi bir dizi, `_` tek karakter); büyük-küçük harf Türkçe kurala göre yok sayılır. */
function ilikeUyar(deger: unknown, desen: string): boolean {
  if (typeof deger !== 'string') return false
  const kaynak = Array.from(desen.toLocaleLowerCase('tr'))
    .map((k) => (k === '%' ? '.*' : k === '_' ? '.' : k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('')
  return new RegExp(`^${kaynak}$`, 'su').test(deger.toLocaleLowerCase('tr'))
}

/** `or(...)` bileşenlerini üst düzey virgülden böler (parantez ve çift tırnak içindeki virgül ayırıcı değildir). */
function orParcalari(metin: string): string[] {
  const sonuc: string[] = []
  let derinlik = 0
  let tirnak = false
  let ak = ''
  for (const k of metin) {
    if (k === '"') tirnak = !tirnak
    else if (!tirnak && k === '(') derinlik += 1
    else if (!tirnak && k === ')') derinlik -= 1
    if (k === ',' && derinlik === 0 && !tirnak) {
      sonuc.push(ak)
      ak = ''
    } else ak += k
  }
  if (ak !== '') sonuc.push(ak)
  return sonuc
}

function tirnaksiz(deger: string): string {
  return deger.length >= 2 && deger.startsWith('"') && deger.endsWith('"') ? deger.slice(1, -1) : deger
}

function orSuzgeci(parca: string): Suzgec {
  const ilk = parca.indexOf('.')
  const ikinci = ilk < 0 ? -1 : parca.indexOf('.', ilk + 1)
  if (ilk < 0 || ikinci < 0) throw new DesteklenmeyenSuzgec()
  const kolon = parca.slice(0, ilk)
  const islem = parca.slice(ilk + 1, ikinci)
  const deger = parca.slice(ikinci + 1)
  if (islem === 'is' && deger === 'null') return (s) => (s[kolon] ?? null) === null
  if (islem === 'eq') return (s) => String(s[kolon] ?? '') === tirnaksiz(deger)
  if (islem === 'neq') return (s) => String(s[kolon] ?? '') !== tirnaksiz(deger)
  if (islem === 'ilike') return (s) => ilikeUyar(s[kolon], tirnaksiz(deger))
  if (islem === 'in' && deger.startsWith('(') && deger.endsWith(')')) {
    const liste = deger.slice(1, -1).split(',').map(tirnaksiz)
    return (s) => liste.includes(String(s[kolon] ?? ''))
  }
  throw new DesteklenmeyenSuzgec()
}

/** İki değeri sıralar (-1, 0, 1); yalnız metin-metin ya da sayı-sayı karşılaştırılır, öteki durumlarda `null` (süzgeç satırı eler). */
function siraKarsilastir(x: PanelHucre | undefined, y: unknown): -1 | 0 | 1 | null {
  if (typeof x === 'string' && typeof y === 'string') return x < y ? -1 : x > y ? 1 : 0
  if (typeof x === 'number' && typeof y === 'number') return x < y ? -1 : x > y ? 1 : 0
  return null
}

class SahteSorgu implements PromiseLike<SahteSonuc> {
  private kolonlar: string[] | null = null
  private readonly suzgecler: Suzgec[] = []
  private readonly siralar: Array<{ kolon: string; artan: boolean }> = []
  private aralik: { bas: number; son: number } | null = null
  private sinir: number | null = null
  private tekil: 'single' | 'maybeSingle' | null = null
  private yazma = false
  private sayim = false
  private desteklenmeyen = false

  constructor(private readonly satirlar: readonly PanelSatir[]) {}

  select(secim?: string, secenek?: { count?: string }): this {
    if (secenek?.count !== undefined) this.sayim = true
    this.kolonlar = secim === undefined || secim.trim() === '*' ? null : secim.split(',').map((k) => k.trim())
    return this
  }

  eq(kolon: string, deger: unknown): this {
    this.suzgecler.push((s) => (s[kolon] ?? null) === deger)
    return this
  }

  neq(kolon: string, deger: unknown): this {
    this.suzgecler.push((s) => (s[kolon] ?? null) !== deger)
    return this
  }

  /** Ürün kartı komşu gezinmesi (`lt`, `gt`): aynı türden (metin ya da sayı) değerler karşılaştırılır; tür uyuşmazsa ya da değer boşsa satır elenir. */
  lt(kolon: string, deger: unknown): this {
    this.suzgecler.push((s) => siraKarsilastir(s[kolon], deger) === -1)
    return this
  }

  gt(kolon: string, deger: unknown): this {
    this.suzgecler.push((s) => siraKarsilastir(s[kolon], deger) === 1)
    return this
  }

  in(kolon: string, degerler: readonly unknown[]): this {
    this.suzgecler.push((s) => degerler.includes(s[kolon] ?? null))
    return this
  }

  ilike(kolon: string, desen: string): this {
    this.suzgecler.push((s) => ilikeUyar(s[kolon], desen))
    return this
  }

  or(filtre: string): this {
    try {
      const parcalar = orParcalari(filtre).map(orSuzgeci)
      this.suzgecler.push((s) => parcalar.some((p) => p(s)))
    } catch (hata) {
      if (!(hata instanceof DesteklenmeyenSuzgec)) throw hata
      this.desteklenmeyen = true
    }
    return this
  }

  order(kolon: string, secenek?: { ascending?: boolean; nullsFirst?: boolean }): this {
    this.siralar.push({ kolon, artan: secenek?.ascending !== false })
    return this
  }

  range(bas: number, son: number): this {
    this.aralik = { bas, son }
    return this
  }

  limit(n: number): this {
    this.sinir = n
    return this
  }

  maybeSingle(): this {
    this.tekil = 'maybeSingle'
    return this
  }

  single(): this {
    this.tekil = 'single'
    return this
  }

  insert(): this {
    this.yazma = true
    return this
  }

  update(): this {
    this.yazma = true
    return this
  }

  upsert(): this {
    this.yazma = true
    return this
  }

  delete(): this {
    this.yazma = true
    return this
  }

  private sonuc(): SahteSonuc {
    if (this.yazma) return { data: null, error: SALT_OKUNUR, status: 403 }
    if (this.desteklenmeyen) return { data: null, error: DESTEKLENMEYEN, status: 400 }
    let satirlar = this.satirlar.filter((s) => this.suzgecler.every((f) => f(s)))
    for (const sira of [...this.siralar].reverse()) {
      satirlar = [...satirlar].sort((a, b) => {
        const x = a[sira.kolon] ?? null
        const y = b[sira.kolon] ?? null
        if (x === y) return 0
        if (x === null) return 1
        if (y === null) return -1
        return (x < y ? -1 : 1) * (sira.artan ? 1 : -1)
      })
    }
    const toplam = satirlar.length
    // Gerçek PostgREST, satır sayısını aşan başlangıç noktasında 416 / PGRST103 verir (ilk sayfa hariç).
    if (this.aralik !== null) {
      if (this.aralik.bas > 0 && this.aralik.bas >= toplam) return { data: null, error: { message: 'istenen aralık karşılanamıyor', code: 'PGRST103' }, status: 416 }
      satirlar = satirlar.slice(this.aralik.bas, this.aralik.son + 1)
    }
    if (this.sinir !== null) satirlar = satirlar.slice(0, this.sinir)
    const kolonlar = this.kolonlar
    const izdusum = satirlar.map((s) => (kolonlar === null ? { ...s } : Object.fromEntries(kolonlar.map((k) => [k, s[k] ?? null]))))
    if (this.tekil === null) return { data: izdusum, ...(this.sayim ? { count: toplam } : {}), error: null, status: 200 }
    const ilk = izdusum[0] ?? null
    if (ilk === null && this.tekil === 'single') return { data: null, error: { message: 'satır yok', code: 'PGRST116' }, status: 406 }
    return { data: ilk, error: null, status: 200 }
  }

  then<T1 = SahteSonuc, T2 = never>(
    tamam?: ((deger: SahteSonuc) => T1 | PromiseLike<T1>) | null,
    hata?: ((neden: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return Promise.resolve(this.sonuc()).then(tamam, hata)
  }
}

/** Örnek veriyle konuşan, oturumu hep AÇIK ve kiracısı belli sahte istemci. Gerçek istemcinin tipine yalnız burada daraltılır (okuma katmanları DI ile bunu alır). */
export function sahtePanelIstemcisi(veri: PanelOlcumVerisi): SupabaseClient<Database> {
  const istemci = {
    auth: {
      getUser: async () => ({ data: { user: { id: veri.kullanici.id, email: veri.kullanici.eposta } }, error: null }),
      getClaims: async () => ({
        data: { claims: { sub: veri.kullanici.id, app_metadata: { tenant_id: veri.kullanici.kiraciId } } },
        error: null,
      }),
    },
    from: (tablo: string) => new SahteSorgu(veri.tablolar[tablo] ?? []),
    // RPC: kayıtlı yanıt olduğu gibi döner (argüman yok sayılır). Kayıtsız ad görünür hata verir, boş liste varsayılmaz.
    rpc: (ad: string, argumanlar: Record<string, unknown> = {}) => {
      const kayit = Object.hasOwn(veri.rpcler, ad) ? veri.rpcler[ad] : undefined
      const yanit: SahteSonuc = Object.hasOwn(veri.rpcler, ad)
        ? { data: typeof kayit === 'function' ? (kayit as (a: Record<string, unknown>) => unknown)(argumanlar) : kayit, error: null, status: 200 }
        : { data: null, error: { message: `ölçüm örnek verisinde rpc yok: ${ad}`, code: 'OLCUM_RPC_YOK' }, status: 404 }
      // Tablo döndüren RPC'lerde (`admin_list_all_users` gibi) PostgREST `.select(kolonlar)` ve `.in(kolon, değerler)` süzgeçlerini destekler: süzgeç TAM satırda, kolon
      // seçimi en sonda uygulanır (gerçek davranış); dizi olmayan yanıtta ikisi de yanıtı değiştirmez.
      let kolonlar: string[] | null = null
      const suzgecler: Array<(s: Record<string, unknown>) => boolean> = []
      const sonuc: PromiseLike<SahteSonuc> & { abortSignal: () => unknown; select: (k: string) => unknown; in: (k: string, d: readonly unknown[]) => unknown } = {
        // Gerçek istemcide zaman aşımı sinyali zincire eklenir; sahte yanıt anlıktır, sinyal yok sayılır.
        abortSignal: () => sonuc,
        select: (k) => {
          kolonlar = k.trim() === '*' ? null : k.split(',').map((x) => x.trim())
          return sonuc
        },
        in: (k, d) => {
          suzgecler.push((s) => d.includes(s[k] ?? null))
          return sonuc
        },
        then: (tamam, hata) => {
          const veri: unknown = yanit.data
          const dizi = Array.isArray(veri) ? (veri as unknown[]) : null
          const sonucVeri =
            dizi === null || (kolonlar === null && suzgecler.length === 0)
              ? veri
              : dizi
                  .filter((s) => typeof s === 'object' && s !== null && suzgecler.every((f) => f(s as Record<string, unknown>)))
                  .map((s) => (kolonlar === null ? s : Object.fromEntries(kolonlar.map((k) => [k, (s as Record<string, unknown>)[k] ?? null]))))
          return Promise.resolve({ ...yanit, data: sonucVeri }).then(tamam, hata)
        },
      }
      return sonuc
    },
  }
  return istemci as unknown as SupabaseClient<Database>
}
