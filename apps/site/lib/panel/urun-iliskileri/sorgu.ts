import type { Dil } from '@/lib/dil'
import { urunKartiAdresi } from '@/lib/panel/adres'
import { ADRES_ONEKI } from '@/lib/panel/liste/adres'
import { type ListeDurumu, SAYFA_BOYUTU, type Sira } from '@/lib/panel/liste/tipler'
import type { KartSekmesi } from '@/lib/panel/urunler/kart-tipleri'

import { iliskiTuruMu, type IliskiSatiri, type IliskiTuru } from './tipler'

/**
 * Panel › Ürün ilişkileri liste mantığı (URN-383; UI-3, UI-4, IM-5). Saf: DOM, ağ ve React yok. İlişkiler BÜTÜN olarak gelir (`okuma.ts`); arama, süzgeç,
 * sıralama ve sayfalama burada, SUNUCUDA yapılır ve istemciye yalnız sayfa satırları (50) gider. Adres durumu (`lk-` parametreleri, `lib/panel/liste/adres.ts`)
 * beyaz listeden geçer: bilinmeyen süzgeç değeri ya da sıralama sütunu sonucu etkilemez.
 */

export const ILISKI_BOYUT = SAYFA_BOYUTU
/** Süzgeç ve sütun kimlikleri (adreste `lk-s-iliski`, `lk-s-urun`, `lk-o=urun:artan`). */
export const SUZGEC_ILISKI = 'iliski'
export const SUZGEC_URUN = 'urun'
export const SIRA_URUN = 'urun'
export const SIRA_ILISKILI = 'iliskili'
export const SIRA_ILISKI = 'iliski'
export const ILISKI_ARAMA_SINIRI = 100

/** Sayfanın `searchParams`'ından sorguyu üretir: yalnız `lk-` parametreleri (ilk değer). Başka parametre istemciye taşınmaz. */
export function iliskiSorgusuUret(parametreler: Record<string, string | string[] | undefined> | undefined): string {
  const p = new URLSearchParams()
  for (const [anahtar, deger] of Object.entries(parametreler ?? {})) {
    const ilk = Array.isArray(deger) ? deger[0] : deger
    if (ilk !== undefined && anahtar.startsWith(ADRES_ONEKI)) p.set(anahtar, ilk)
  }
  return p.toString()
}

/** IM-3: dile göre ad (EN yoksa TR); ad hiç yoksa kod. */
export function gorunenAd(kod: string, adTr: string | null, adEn: string | null, dil: Dil): string {
  if (dil === 'en' && adEn !== null) return adEn
  return adTr ?? kod
}

export const kaynakAdi = (s: IliskiSatiri, dil: Dil): string => gorunenAd(s.kaynakKodu, s.kaynakAdTr, s.kaynakAdEn, dil)
export const hedefAdi = (s: IliskiSatiri, dil: Dil): string => gorunenAd(s.hedefKodu, s.hedefAdTr, s.hedefAdEn, dil)

/** Sayfa satırı + iki ürün kartının adresi (sunucuda hesaplanır: istemci paketine adres modülü ve plan tablosu girmez). */
export interface IliskiListeSatiri extends IliskiSatiri {
  /** Kaynak ürünün kartı, İlişkiler sekmesiyle (UI-5: çift tık, Enter, menü). */
  kaynakAdresi: string
  /** İlişkili ürünün kartı, varsayılan sekmeyle. */
  hedefAdresi: string
}

const SEKME_ILISKI: KartSekmesi = 'iliski'

export function adresliSatirlar(satirlar: readonly IliskiSatiri[], dil: Dil): IliskiListeSatiri[] {
  return satirlar.map((s) => ({ ...s, kaynakAdresi: `${urunKartiAdresi(dil, s.kaynakKodu)}?sekme=${SEKME_ILISKI}`, hedefAdresi: urunKartiAdresi(dil, s.hedefKodu) }))
}

const kucult = (m: string): string => m.toLocaleLowerCase('en-US')

export interface IliskiSayimlari {
  /** Toplam ilişki kaydı (IM-5). */
  toplam: number
  /** Farklı kaynak ürün sayısı. */
  urun: number
  tur: Readonly<Record<IliskiTuru, number>>
}

/** IM-5: tür başına sayı (beş anahtar da vardır, 0 dahil), toplam ve farklı kaynak ürün. Süzgeçten bağımsızdır (BÜTÜN kayıtlar). */
export function iliskiSayimlari(satirlar: readonly IliskiSatiri[]): IliskiSayimlari {
  const tur: Record<IliskiTuru, number> = { aksesuar: 0, zorunlu: 0, alternatif: 0, yedek: 0, uyumsuz: 0 }
  const urunler = new Set<string>()
  for (const s of satirlar) {
    tur[s.tur] += 1
    urunler.add(s.kaynakKodu)
  }
  return { toplam: satirlar.length, urun: urunler.size, tur }
}

/** Ürün süzgeci seçenekleri: kaynak ürün (değer = kod), dile göre ad, adet; ada göre sıralı (UI-3). */
export function urunSecenekleri(satirlar: readonly IliskiSatiri[], dil: Dil): Array<{ deger: string; ad: string; n: number }> {
  const yerel = dil === 'en' ? 'en' : 'tr'
  const harita = new Map<string, { deger: string; ad: string; n: number }>()
  for (const s of satirlar) {
    const mevcut = harita.get(s.kaynakKodu)
    if (mevcut === undefined) harita.set(s.kaynakKodu, { deger: s.kaynakKodu, ad: kaynakAdi(s, dil), n: 1 })
    else mevcut.n += 1
  }
  return [...harita.values()].sort((a, b) => a.ad.localeCompare(b.ad, yerel, { numeric: true }) || (a.deger < b.deger ? -1 : a.deger > b.deger ? 1 : 0))
}

/** Arama: ürün kodu ve adı (TR/EN), ilişkili ürün kodu ve adı (TR/EN) ve ilişki türünün görünen adı. */
function aramaMetni(s: IliskiSatiri, turAdi: (t: IliskiTuru) => string): string {
  return kucult([s.kaynakKodu, s.kaynakAdTr ?? '', s.kaynakAdEn ?? '', s.hedefKodu, s.hedefAdTr ?? '', s.hedefAdEn ?? '', turAdi(s.tur)].join('\n'))
}

export interface IliskiSayfasi {
  satirlar: readonly IliskiSatiri[]
  /** Süzgeçten sonraki toplam satır. */
  toplam: number
  sayfa: number
  boyut: number
}

const SIRALAR: readonly string[] = [SIRA_URUN, SIRA_ILISKILI, SIRA_ILISKI]

const kimlikKarsilastir = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

function karsilastir(a: IliskiSatiri, b: IliskiSatiri, sira: Sira, dil: Dil, turAdi: (t: IliskiTuru) => string): number {
  const yon = sira.yon === 'azalan' ? -1 : 1
  const yerel = dil === 'en' ? 'en' : 'tr'
  const metin = (x: string, y: string): number => x.localeCompare(y, yerel, { numeric: true })
  let fark = 0
  if (sira.id === SIRA_URUN) fark = metin(kaynakAdi(a, dil), kaynakAdi(b, dil))
  else if (sira.id === SIRA_ILISKILI) fark = metin(hedefAdi(a, dil), hedefAdi(b, dil))
  else fark = metin(turAdi(a.tur), turAdi(b.tur))
  if (fark !== 0) return fark * yon
  // Kararlı sayfalama için sabit ikinci anahtarlar (yön bunlara uygulanmaz): ürün adı, ürün kodu, sıra, ilişkili ürün adı, kimlik.
  return metin(kaynakAdi(a, dil), kaynakAdi(b, dil)) || metin(a.kaynakKodu, b.kaynakKodu) || a.sira - b.sira || metin(hedefAdi(a, dil), hedefAdi(b, dil)) || kimlikKarsilastir(a.id, b.id)
}

function kayitSirasi(satirlar: readonly IliskiSatiri[]): IliskiSatiri[] {
  const kume = new Map<string, IliskiSatiri[]>()
  for (const s of satirlar) {
    const k = kume.get(s.kaynakKodu)
    if (k === undefined) kume.set(s.kaynakKodu, [s])
    else k.push(s)
  }
  return [...kume.values()].flat()
}

/**
 * Adres durumunun arama ve süzgeçlerini (tür, ürün) uygular; sıralama ve sayfalama YOK. Sayfa (`iliskiSayfasi`) ve "süzgece uyan hepsini seç" kimlik okuması (`iliskiKimlikleri`)
 * AYNI işlevi kullanır (URN-435: süzgeç koşulu kopyalanmaz).
 */
export function iliskiSuz(satirlar: readonly IliskiSatiri[], durum: ListeDurumu, turAdi: (t: IliskiTuru) => string): IliskiSatiri[] {
  const ara = kucult(durum.arama.trim().slice(0, ILISKI_ARAMA_SINIRI))
  const turSuz = durum.suzgec[SUZGEC_ILISKI]
  const urunSuz = durum.suzgec[SUZGEC_URUN]
  const turGecerli = iliskiTuruMu(turSuz) ? turSuz : null
  const urunGecerli = urunSuz !== undefined && urunSuz !== '' ? urunSuz : null

  return satirlar.filter((s) => {
    if (turGecerli !== null && s.tur !== turGecerli) return false
    if (urunGecerli !== null && s.kaynakKodu !== urunGecerli) return false
    return ara === '' || aramaMetni(s, turAdi).includes(ara)
  })
}

/** Süzgece uyan bütün ilişki satırlarının kimlikleri (yalnız kimlik; sıra ve sayfa yok). */
export function iliskiKimlikleri(satirlar: readonly IliskiSatiri[], durum: ListeDurumu, turAdi: (t: IliskiTuru) => string): string[] {
  return iliskiSuz(satirlar, durum, turAdi).map((s) => s.id)
}

/** Adres durumunu (arama, süzgeçler, sıra, sayfa) bütün satırlara uygular ve istenen sayfayı döndürür. Sayfa toplamı aşarsa son sayfa verilir. */
export function iliskiSayfasi(satirlar: readonly IliskiSatiri[], durum: ListeDurumu, dil: Dil, turAdi: (t: IliskiTuru) => string, boyut: number = ILISKI_BOYUT): IliskiSayfasi {
  const suzulen = iliskiSuz(satirlar, durum, turAdi)
  const sira: Sira | null = durum.sira !== null && SIRALAR.includes(durum.sira.id) ? durum.sira : null
  // Sıra seçilmediyse prototip: kayıt (ekleme) sırası, ad sırası DEĞİL (Tasarım ölçümü 28 Aralık). Okuma kayıtları oluşturma sırasıyla verir; kaynak ürünler ilk göründükleri sırayla
  // kümelenir (prototip `iliskiler()`: ürün başına ilişki listesi), küme içinde kayıt sırası korunur. Sıralama başlığa basınca gelir.
  const sirali = sira === null ? kayitSirasi(suzulen) : [...suzulen].sort((a, b) => karsilastir(a, b, sira, dil, turAdi))

  const b = Math.max(1, boyut)
  const sonSayfa = Math.max(1, Math.ceil(sirali.length / b))
  const sayfa = Math.min(sonSayfa, Math.max(1, Math.trunc(durum.sayfa) || 1))
  return { satirlar: sirali.slice((sayfa - 1) * b, sayfa * b), toplam: sirali.length, sayfa, boyut: b }
}
