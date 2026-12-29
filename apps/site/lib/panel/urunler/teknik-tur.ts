import type { KartSozlugu } from '@/lib/panel/urunler/kart-sozluk'
import teknikAlanlari from '@/lib/katalog/sayfa/teknik-alanlar.json'
import prototip from '@/lib/katalog/sayfa/teknik-prototip.json'
import { EK_ANAHTAR } from '@/lib/katalog/sayfa/teknik-gruplari'

/**
 * Firmanın KENDİ ürününün Teknik sekmesi, türün alan listesiyle (URN-425, OPS kararı 29 Aralık; prototip `urun-mantik.js:30-32` `KT.turAlanlari`):
 * türün prototipteki listesindeki alanların TAMAMI prototipteki grup ve sırayla çizilir, değeri olmayan alan boş girdi olarak. Liste kaynağı `teknik-prototip.json`
 * (prototip dosyasının tür listeleri); site eki alanlar (`teknik-alanlar.json`, URN-339 ve sonrası) YALNIZ üründe dolu değer varsa çizilir.
 *
 * Alan → veritabanı anahtarı eşlemesi sözlükteki `db` listesindendir: ürünün dolu olan ilk anahtarı; yoksa listede `katalog_ozellik`te (kart sözlüğü) bulunan ilk anahtar.
 * Karşılığı sözlükte olmayan alan için anahtar UYDURULMAZ: satırın `anahtar`ı `null` olur ve girdi kapalı kalır ("Henüz açık değil"). Bu modül saftır; yazma yolu
 * `kart-form.ts`tedir ve yalnız dolu değeri yazar (boş girdi hiçbir şey göndermez).
 */

interface AlanSozlugu {
  tr: string
  en: string
  grup: string
  db?: readonly string[]
}
interface ProtoAlan {
  tip: string
  birim?: string
  birimEn?: string
  ornek?: string
  ornekEn?: string
  secenek?: readonly string[]
}

const GRUPLAR: Readonly<Record<string, readonly string[]>> = teknikAlanlari.gruplar
const ALANLAR: Readonly<Record<string, AlanSozlugu>> = teknikAlanlari.alanlar
const SITE_TURLERI: Readonly<Record<string, readonly string[]>> = teknikAlanlari.tur
const PROTO_TURLERI: Readonly<Record<string, readonly string[]>> = prototip.tur
const PROTO_ALANLARI: Readonly<Record<string, ProtoAlan>> = prototip.alan

/** Prototipte türün liste sütunu tanımı yoksa varsayılan (katalog.js `turKolon`). */
const VARSAYILAN_SUTUN: readonly string[] = ['debi', 'basinc', 'ses']

export type TurAlanTipi = 'sayi' | 'metin' | 'secim'

export interface TurSatiri {
  /** Prototip alan kimliği (`debi`, `cap`…). */
  id: string
  ad: string
  /** Yazılacak/okunacak veritabanı anahtarı; sözlükte karşılığı yoksa `null` (girdi kapalı, "Henüz açık değil"). */
  anahtar: string | null
  /** Üründe bu anahtarın değeri VAR. */
  dolu: boolean
  /** Türün liste sütunlarındadır: etikette "· listede görünür". */
  listede: boolean
  tip: TurAlanTipi
  /** Değer birimi (sözlükteki birim, yoksa prototipin birimi); yok = `null`. */
  birim: string | null
  secenek: readonly string[] | null
  /** Boş girdideki örnek biçim ipucu (prototip `a.ornek`); yoksa `null`. */
  ornek: string | null
}

export interface TurGrubu {
  kod: string
  ad: string
  satirlar: readonly TurSatiri[]
}

function tipCoz(tip: string | undefined): TurAlanTipi {
  return tip === 'sayi' ? 'sayi' : tip === 'secim' ? 'secim' : 'metin'
}

/**
 * @param turKodu tür (kategori kodu); prototip listesinde yoksa `null` döner (çağıran eski sözlük gruplamasına düşer).
 * @param dolu ürünün DOLU teknik anahtarları.
 * @param listeKolonlari türün `kart_kolonlari` (veritabanı anahtarları); yok ise prototipin varsayılanı (debi, basınç, ses).
 */
export function turGruplari(turKodu: string | null, dolu: ReadonlySet<string>, sozluk: KartSozlugu | null, dil: 'tr' | 'en', listeKolonlari: readonly string[] | null): TurGrubu[] | null {
  if (turKodu === null || !Object.prototype.hasOwnProperty.call(PROTO_TURLERI, turKodu)) return null
  const protoListe = new Set(PROTO_TURLERI[turKodu])
  const siteListe = SITE_TURLERI[turKodu] ?? PROTO_TURLERI[turKodu] ?? []
  const sozlukte = new Set((sozluk?.alanlar ?? []).map((a) => a.anahtar))
  const sozlukBirimi = new Map((sozluk?.alanlar ?? []).map((a) => [a.anahtar, a.birim] as const))
  const kullanilan = new Set<string>()
  const sutun = listeKolonlari === null || listeKolonlari.length === 0 ? null : new Set(listeKolonlari)
  const gruplar: TurGrubu[] = []
  for (const [kod, adlar] of Object.entries(GRUPLAR)) {
    const satirlar: TurSatiri[] = []
    for (const id of siteListe) {
      const alan = ALANLAR[id]
      if (alan === undefined || alan.grup !== kod) continue
      const adaylar = [...(alan.db ?? []), ...(EK_ANAHTAR[id] ?? [])]
      const doluAnahtar = adaylar.find((k) => dolu.has(k) && !kullanilan.has(k))
      // Site eki alan (prototip listesinde yok) yalnız dolu değer varsa çizilir.
      if (!protoListe.has(id) && doluAnahtar === undefined) continue
      const anahtar = doluAnahtar ?? adaylar.find((k) => sozlukte.has(k) && !kullanilan.has(k)) ?? null
      if (anahtar !== null) kullanilan.add(anahtar)
      const p = PROTO_ALANLARI[id]
      const protoBirim = (dil === 'en' ? p?.birimEn : undefined) ?? p?.birim ?? ''
      const birim = (anahtar === null ? null : (sozlukBirimi.get(anahtar) ?? null)) ?? (protoBirim === '' ? null : protoBirim)
      satirlar.push({
        id,
        ad: dil === 'tr' ? alan.tr : alan.en,
        anahtar,
        dolu: anahtar !== null && dolu.has(anahtar),
        listede: sutun === null ? VARSAYILAN_SUTUN.includes(id) : adaylar.some((k) => sutun.has(k)),
        tip: tipCoz(p?.tip),
        birim,
        secenek: p?.secenek ?? null,
        ornek: (dil === 'en' ? p?.ornekEn : undefined) ?? p?.ornek ?? null,
      })
    }
    if (satirlar.length > 0) gruplar.push({ kod, ad: (dil === 'tr' ? adlar[0] : adlar[1]) ?? kod, satirlar })
  }
  return gruplar
}

/** Türün çizdiği satırlara girmeyen DOLU anahtarlar (eski sözlük gruplamasıyla çizilir; veri kaybolmaz). */
export function turDisiAnahtarlar(gruplar: readonly TurGrubu[], doluAnahtarlar: readonly string[]): string[] {
  const kullanilan = new Set(gruplar.flatMap((g) => g.satirlar.flatMap((s) => (s.anahtar === null ? [] : [s.anahtar]))))
  return doluAnahtarlar.filter((k) => !kullanilan.has(k))
}

/** Kayıtta YENİ yazılabilecek anahtarlar (satır var, değer yok, anahtar sözlükte): kayıt hesabı tip ve birimi buradan alır. */
export function yeniTeknikAlanlari(gruplar: readonly TurGrubu[]): Record<string, { tur: 'sayi' | 'sayi-birim' | 'metin'; birim: string | null }> {
  const sonuc: Record<string, { tur: 'sayi' | 'sayi-birim' | 'metin'; birim: string | null }> = {}
  for (const g of gruplar) {
    for (const s of g.satirlar) {
      if (s.anahtar === null || s.dolu) continue
      sonuc[s.anahtar] = s.tip === 'sayi' ? { tur: s.birim === null ? 'sayi' : 'sayi-birim', birim: s.birim } : { tur: 'metin', birim: null }
    }
  }
  return sonuc
}
