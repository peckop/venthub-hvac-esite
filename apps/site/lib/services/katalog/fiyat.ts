import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { KatalogOkumaHatasi, type KatalogHataKaynagi } from './hata'

/**
 * Fiyat süzgeci (URN-188 D4). Görünür fiyatın TEK okuma yolu SECURITY DEFINER `vitrin_fiyat` RPC'sidir: fiyat tablolarında anon
 * için GRANT yoktur ve listeleyen RPC'ler fiyat döndürmez (taslak §2). Bu dosya `vitrin_fiyat` adının geçtiği TEK üretim
 * dosyasıdır (`guvenlik.test.ts` bekçisi); barrel (`index.ts`) fiyat adı taşımaz ve bu modülü dışa vermez.
 *
 * Önbellek yok: sonuç oturuma bağlıdır (taslak §2: anon → standart liste, oturumlu → organizations.tier_level) ve
 * `unstable_cache` onu kullanıcılar arası paylaştırırdı. İstek içi tekilleştirme `yukleyici.ts`teki `React.cache` ile olur (istek bitince düşer). Süzgeç
 * `unstable_cache`'in DIŞINDA kalır (rendering-cache-standard §2, INV-FIYAT-SIZINTI-3).
 */
const RPC_ADI = 'vitrin_fiyat'

/** RPC'nin tek çağrıda kabul ettiği en çok kimlik (taslak §2: `vitrin_fiyat(uuid[])`, en çok 100). */
export const FIYAT_KIMLIK_SINIRI = 100

const TEKLIF: VitrinFiyati = { durum: 'teklif' }
const PARA_BIRIMI = /^[A-Z]{3}$/

export type VitrinFiyati =
  | { readonly durum: 'teklif' }
  | { readonly durum: 'fiyat'; readonly net: number; readonly brut: number; readonly para: string }

/**
 * Fiyatın hangi yüzeyde istenebileceği (rendering-cache-standard §2 tablosu, birebir). Anahtar yüzey, değer "fiyat görünebilir mi".
 * `vitrin_fiyat`'ı çağıran kod önce `fiyatGosterilirMi` ile yüzeyini sorar; kart, kategori, keşif, marka, ana sayfa ve arama
 * HAYIR'dır (PS-042: kart fiyat taşımazsa keşif önbelleği fiyat değişiminden tazelenmek zorunda kalmaz).
 * Bu tablo "`vitrin_fiyat` buradan istenebilir mi" sorusunun cevabıdır; cetvel §2'deki EVET ise "fiyat görünür" demektir,
 * kaynağı söylemez. OPS kararı (12 Ara, URN-188): `admin` ve `hesabim` fiyatı görür ama kendi servislerinden okur,
 * `vitrin_fiyat`'ı çağırmaz → burada `false`. Statik vitrin kişiye özel olamaz: PDP ve JSON-LD anon standart liste
 * gösterir; kademeli (tier) fiyat yalnız oturumlu yüzeylerde (sepet, ödeme) Satış'ın çerezli yolundan gelir.
 */
export const FIYAT_YUZEYLERI = {
  pdp: true,
  'varyant-secici': true,
  'json-ld-offer': true,
  sepet: true,
  odeme: true,
  'siparis-ozeti': true,
  hesabim: false,
  admin: false,
  'aile-karti': false,
  'model-karti': false,
  kategori: false,
  kesif: false,
  marka: false,
  'ana-sayfa': false,
  arama: false,
} as const

export type FiyatYuzeyi = keyof typeof FIYAT_YUZEYLERI

/** Bilinmeyen yüzey (tip aşılarak gelen dizgi) KAPALIdır: fiyat izinli listeye girmedikçe gösterilmez. */
export function fiyatGosterilirMi(yuzey: FiyatYuzeyi): boolean {
  return Object.hasOwn(FIYAT_YUZEYLERI, yuzey) && FIYAT_YUZEYLERI[yuzey]
}

/** Çağıran sınırı aşan kimlik listesi verdi: RPC çağrılmaz (çağıranın hatası; veritabanı hatası değildir). */
export class FiyatKimlikSinirHatasi extends Error {
  readonly istenen: number
  readonly sinir: number

  constructor(istenen: number) {
    super(`vitrin fiyatı: en çok ${FIYAT_KIMLIK_SINIRI} model kimliği istenebilir (istenen: ${istenen})`)
    this.name = 'FiyatKimlikSinirHatasi'
    this.istenen = istenen
    this.sinir = FIYAT_KIMLIK_SINIRI
  }
}

/**
 * `vitrin_fiyat` imzası, taslaktan (docs/plans/yeni-site-katalog-sema-taslak-2026-11-01.md §2): tek `uuid[]` parametre, net ve
 * brüt NULL olabilir. Taslakta YAZILI OLMAYAN iki ad ALT-276 ile uyuşturulacak: parametre adı (M2 geleneği `p_` ön eki) ve
 * dönüş kolonları (M1 fiyat tablosunun kolon adları: model_id, net, brut, para_birimi).
 */
interface VitrinFiyatArgumanlari {
  p_model_idleri: string[]
}

interface VitrinFiyatSatiri {
  model_id: string
  net: number | null
  brut: number | null
  para_birimi: string | null
}

interface VitrinFiyatRpc {
  rpc(
    ad: typeof RPC_ADI,
    args: VitrinFiyatArgumanlari,
  ): PromiseLike<{ data: VitrinFiyatSatiri[] | null; error: KatalogHataKaynagi | null }>
}

function sozlesmeIhlali(ayrinti: string): KatalogOkumaHatasi {
  return new KatalogOkumaHatasi(RPC_ADI, { message: `RPC sözleşmesi bozuk: ${ayrinti}` })
}

/**
 * Fail-closed: satır yoksa (yayında olmayan ya da olmayan model) ya da net/brüt'ten biri NULL ise TEKLİF; dolu olan tutar da
 * sonuca girmez (yarım fiyat sızmaz, INV-FIYAT-SIZINTI-3). Tutarlar doluyken para birimi yoksa ya da sayı değilse fiyat
 * çizilmez ve teklife de sessizce çevrilmez: veri bozuktur, `KatalogOkumaHatasi` ile yükselir.
 */
function fiyatiCoz(satir: VitrinFiyatSatiri | undefined): VitrinFiyati {
  if (satir === undefined || satir.net === null || satir.brut === null) return TEKLIF
  const { net, brut, para_birimi: para } = satir
  if (!Number.isFinite(net) || !Number.isFinite(brut)) throw sozlesmeIhlali(`tutar sayı değil (${satir.model_id})`)
  if (para === null || !PARA_BIRIMI.test(para)) throw sozlesmeIhlali(`para birimi geçersiz (${satir.model_id})`)
  return { durum: 'fiyat', net, brut, para }
}

/**
 * Model kimliklerinin görünür fiyatı. Sonuç, istenen (tekilleştirilmiş) HER kimlik için bir giriş taşır: fiyat ya da teklif.
 * En çok 100 benzersiz kimlik (aşarsa `FiyatKimlikSinirHatasi`, RPC çağrılmaz); boş dizi RPC çağırmaz. RPC hatası yutulmaz.
 */
export async function vitrinFiyatlari(
  supabase: SupabaseClient<Database>,
  modelIdleri: readonly string[],
): Promise<ReadonlyMap<string, VitrinFiyati>> {
  const kimlikler = [...new Set(modelIdleri)]
  if (kimlikler.length > FIYAT_KIMLIK_SINIRI) throw new FiyatKimlikSinirHatasi(kimlikler.length)
  if (kimlikler.length === 0) return new Map()
  // TEK tür köprüsü: `vitrin_fiyat` henüz src/types/database.types.ts'te yok (ALT-276 M2); üretilmiş tipler gelince bu arayüz ve
  // köprü silinir, çağrı tipten doğrulanır. Köprü yalnız `rpc` yüzeyini ve yalnız `vitrin_fiyat` adını açar.
  const { data, error } = await (supabase as VitrinFiyatRpc).rpc(RPC_ADI, { p_model_idleri: kimlikler })
  if (error !== null) throw new KatalogOkumaHatasi(RPC_ADI, error)
  const istenen = new Set(kimlikler)
  const satirlar = new Map<string, VitrinFiyatSatiri>()
  for (const satir of data ?? []) {
    if (!istenen.has(satir.model_id)) continue
    if (satirlar.has(satir.model_id)) throw sozlesmeIhlali(`aynı model için birden çok satır: ${satir.model_id}`)
    satirlar.set(satir.model_id, satir)
  }
  return new Map(kimlikler.map((kimlik) => [kimlik, fiyatiCoz(satirlar.get(kimlik))]))
}
