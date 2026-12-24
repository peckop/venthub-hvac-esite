import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import type { OlcumHesapVerisi, OlcumSatiri } from './ornek-veri'

/**
 * Hesabım ölçüm ortamının SALT OKUNUR sahte istemcisi (ALT-392). Hiçbir ağ çağrısı yapmaz, hiçbir ortam değişkeni ve çerez okumaz; yalnız verilen örnek
 * veriyi, Hesabım servislerinin kullandığı sorgu zinciri (`select`, `eq`, `neq`, `order`, `limit`, `maybeSingle`, `single`) kadarıyla yanıtlar.
 * YAZMA YOK: `insert`, `update`, `delete`, `upsert` açık bir hata sonucu verir (ölçüm ortamı canlı ya da yerel veritabanına yazmaz).
 */

interface SahteSonuc {
  data: unknown
  count?: number
  error: { message: string; code: string } | null
  status: number
}

type Suzgec = { tur: 'eq' | 'neq' | 'in'; kolon: string; deger: unknown }

class SahteSorgu implements PromiseLike<SahteSonuc> {
  private kolonlar: string[] | null = null
  private readonly suzgecler: Suzgec[] = []
  private siralar: Array<{ kolon: string; artan: boolean }> = []
  private sinir: number | null = null
  private tekil: 'single' | 'maybeSingle' | null = null
  private yazma = false
  private sayim = false

  constructor(private readonly satirlar: readonly OlcumSatiri[]) {}

  select(secim?: string, secenek?: { count?: string }): this {
    if (secenek?.count !== undefined) this.sayim = true
    this.kolonlar = secim === undefined || secim.trim() === '*' ? null : secim.split(',').map((k) => k.trim())
    return this
  }

  eq(kolon: string, deger: unknown): this {
    this.suzgecler.push({ tur: 'eq', kolon, deger })
    return this
  }

  neq(kolon: string, deger: unknown): this {
    this.suzgecler.push({ tur: 'neq', kolon, deger })
    return this
  }

  in(kolon: string, degerler: readonly unknown[]): this {
    this.suzgecler.push({ tur: 'in', kolon, deger: [...degerler] })
    return this
  }

  order(kolon: string, secenek?: { ascending?: boolean }): this {
    this.siralar.push({ kolon, artan: secenek?.ascending !== false })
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
    if (this.yazma) return { data: null, error: { message: 'ölçüm ortamı salt okunur', code: 'OLCUM_SALT_OKUNUR' }, status: 403 }
    let satirlar = this.satirlar.filter((s) =>
      this.suzgecler.every((f) => (f.tur === 'eq' ? s[f.kolon] === f.deger : f.tur === 'in' ? Array.isArray(f.deger) && f.deger.includes(s[f.kolon]) : s[f.kolon] !== f.deger)),
    )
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

/** Örnek veriyle konuşan, oturumu hep AÇIK görünen sahte istemci. Gerçek istemcinin tipine yalnız burada daraltılır (servisler DI ile bunu alır). */
export function sahteOlcumIstemcisi(veri: OlcumHesapVerisi): SupabaseClient<Database> {
  const istemci = {
    auth: {
      getUser: async () => ({ data: { user: { id: veri.kullanici.id, email: veri.kullanici.eposta } }, error: null }),
    },
    from: (tablo: string) => new SahteSorgu(veri.tablolar[tablo] ?? []),
    // `rpc(ad)`: kayıtlı örnek satırlar; argüman yok sayılır (gerçek RPC'ler kimliği `auth.uid()`'den alır). Kayıtsız ad boş liste verir.
    rpc: (ad: string) => new SahteSorgu(veri.rpcler[ad] ?? []),
  }
  return istemci as unknown as SupabaseClient<Database>
}
