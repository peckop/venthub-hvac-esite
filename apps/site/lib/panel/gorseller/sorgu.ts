import type { Dil } from '@/lib/dil'
import { urunKartiAdresi } from '@/lib/panel/adres'
import { ADRES_ONEKI } from '@/lib/panel/liste/adres'
import { type ListeDurumu, SAYFA_BOYUTU, type Sira } from '@/lib/panel/liste/tipler'
import { URUN_DURUMLARI } from '@/lib/panel/urunler/tipler'

import { altMetniEksikMi, dosyaAdiOku, gorselAdresi } from './bicim'
import { FOTO_TURLERI, type GorselKaydi, type GorselModeli, type GorselSatiri } from './tipler'

/**
 * Panel › Görseller liste mantığı (URN-386). Saf: DOM, ağ ve React yok. Kayıtlar sayfalı taramayla BÜTÜN olarak gelir (`okuma.ts`); arama, süzgeç, sıralama
 * ve sayfalama burada, SUNUCUDA yapılır ve istemciye yalnız sayfa satırları (50) gider. Adres durumu (`lk-` parametreleri) beyaz listeden geçer:
 * bilinmeyen süzgeç ya da sıralama sütunu sonucu etkilemez.
 */

export const GORSEL_BOYUT = SAYFA_BOYUTU
export const SUZGEC_TUR = 'tur'
export const SUZGEC_ALT = 'alt'
export const SUZGEC_DURUM = 'durum'
export const SIRA_MODEL = 'model'
export const SIRA_SIRA = 'sira'
export const SIRA_TARIH = 'tarih'
/** Varsayılan sıra: en yeni yüklenen üstte (şartname GK-4). */
export const VARSAYILAN_SIRA: Sira = { id: SIRA_TARIH, yon: 'azalan' }
export const ALT_EKSIK = 'eksik'
export const ALT_VAR = 'var'
export const GORSEL_ARAMA_SINIRI = 100

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const GORSEL_ANAHTARI = 'gorsel'

/** Sayfanın `searchParams`'ından sorguyu üretir: `lk-` parametreleri + geçerli (UUID biçimli) `gorsel`. Başka parametre istemciye taşınmaz. */
export function gorselSorgusuUret(parametreler: Record<string, string | string[] | undefined> | undefined): string {
  const p = new URLSearchParams()
  for (const [anahtar, deger] of Object.entries(parametreler ?? {})) {
    const ilk = Array.isArray(deger) ? deger[0] : deger
    if (ilk === undefined) continue
    if (anahtar.startsWith(ADRES_ONEKI)) p.set(anahtar, ilk)
    else if (anahtar === GORSEL_ANAHTARI && UUID.test(ilk)) p.set(anahtar, ilk)
  }
  return p.toString()
}

/** `?gorsel=<kimlik>`: geçerli UUID ise kimlik, yoksa `null` (hiçbir şey seçilmez). */
export function secilenGorselKimligi(sorgu: string): string | null {
  const g = new URLSearchParams(sorgu.startsWith('?') ? sorgu.slice(1) : sorgu).get(GORSEL_ANAHTARI)
  return g !== null && UUID.test(g) ? g : null
}

/** Kayıt + model → liste satırı. Model bulunamadıysa model alanları `null` (uydurma ad/kod yok); adres çözülemezse `adres` null. */
export function satirKur(k: GorselKaydi, model: GorselModeli | undefined, dil: Dil): GorselSatiri {
  return {
    ...k,
    dosyaAdi: dosyaAdiOku(k.yol),
    adres: gorselAdresi(k.yol),
    modelKodu: model?.sku ?? null,
    modelAdTr: model?.adTr ?? null,
    modelAdEn: model?.adEn ?? null,
    kartAdresi: model === undefined ? null : urunKartiAdresi(dil, model.sku),
  }
}

export function satirlariKur(kayitlar: readonly GorselKaydi[], modeller: ReadonlyMap<string, GorselModeli>, dil: Dil): GorselSatiri[] {
  return kayitlar.map((k) => satirKur(k, modeller.get(k.modelId), dil))
}

/** Görünen model adı (etkin dil; İngilizce boşsa Türkçe). */
export const modelAdi = (s: GorselSatiri, dil: Dil): string | null => (dil === 'en' ? (s.modelAdEn ?? s.modelAdTr) : s.modelAdTr)

const kucult = (m: string): string => m.toLocaleLowerCase('en-US')

/** Arama: model adı (TR/EN), model kodu, dosya adı ve alt metin (TR/EN) içinde, büyük-küçük harfe bakmadan. */
export function gorselAramaMetni(s: GorselSatiri): string {
  return kucult([s.modelAdTr ?? '', s.modelAdEn ?? '', s.modelKodu ?? '', s.dosyaAdi, s.altTr ?? '', s.altEn ?? ''].join(' '))
}

export interface GorselSayimlari {
  toplam: number
  /** TR ya da EN alt metni boş olan görsel sayısı (BÜTÜN kayıtlar; süzgeçten bağımsız). */
  altEksik: number
  altVar: number
  tur: Readonly<Record<string, number>>
  durum: Readonly<Record<string, number>>
}

export function gorselSayimlari(satirlar: readonly GorselSatiri[]): GorselSayimlari {
  const tur: Record<string, number> = Object.fromEntries(FOTO_TURLERI.map((t) => [t, 0]))
  const durum: Record<string, number> = Object.fromEntries(URUN_DURUMLARI.map((d) => [d, 0]))
  let altEksik = 0
  for (const s of satirlar) {
    if (altMetniEksikMi(s.altTr, s.altEn)) altEksik += 1
    tur[s.fotoTuru] = (tur[s.fotoTuru] ?? 0) + 1
    durum[s.durum] = (durum[s.durum] ?? 0) + 1
  }
  return { toplam: satirlar.length, altEksik, altVar: satirlar.length - altEksik, tur, durum }
}

export interface GorselSayfasi {
  satirlar: readonly GorselSatiri[]
  /** Süzgeçten sonraki toplam satır. */
  toplam: number
  sayfa: number
  boyut: number
}

const SIRALAR: readonly string[] = [SIRA_MODEL, SIRA_SIRA, SIRA_TARIH]

function karsilastir(a: GorselSatiri, b: GorselSatiri, sira: Sira, dil: Dil): number {
  const yon = sira.yon === 'azalan' ? -1 : 1
  const yerel = dil === 'en' ? 'en' : 'tr'
  const ad = (s: GorselSatiri): string => modelAdi(s, dil) ?? ''
  let fark = 0
  if (sira.id === SIRA_MODEL) fark = ad(a).localeCompare(ad(b), yerel, { numeric: true })
  else if (sira.id === SIRA_SIRA) fark = a.sira - b.sira
  else fark = (Date.parse(a.olusturma) || 0) - (Date.parse(b.olusturma) || 0)
  if (fark !== 0) return fark * yon
  // Kararlı sayfalama için sabit ikinci anahtarlar (yön bunlara uygulanmaz): model adı, sıra, kimlik.
  return ad(a).localeCompare(ad(b), yerel, { numeric: true }) || a.sira - b.sira || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/**
 * Adres durumunun arama ve süzgeçlerini (tür, alt metin, durum) uygular; sıralama ve sayfalama YOK. Sayfa (`gorselSayfasi`) ve "süzgece uyan hepsini seç" kimlik okuması
 * (`gorselKimlikleri`) AYNI işlevi kullanır (URN-435: süzgeç koşulu kopyalanmaz).
 */
export function gorselSuz(satirlar: readonly GorselSatiri[], durum: ListeDurumu): GorselSatiri[] {
  const ara = kucult(durum.arama.trim().slice(0, GORSEL_ARAMA_SINIRI))
  const tur = durum.suzgec[SUZGEC_TUR]
  const alt = durum.suzgec[SUZGEC_ALT]
  const durumSuz = durum.suzgec[SUZGEC_DURUM]
  const turGecerli = tur !== undefined && (FOTO_TURLERI as readonly string[]).includes(tur) ? tur : null
  const altGecerli = alt === ALT_EKSIK || alt === ALT_VAR ? alt : null
  const durumGecerli = durumSuz !== undefined && (URUN_DURUMLARI as readonly string[]).includes(durumSuz) ? durumSuz : null

  return satirlar.filter((s) => {
    if (turGecerli !== null && s.fotoTuru !== turGecerli) return false
    if (durumGecerli !== null && s.durum !== durumGecerli) return false
    if (altGecerli !== null && altMetniEksikMi(s.altTr, s.altEn) !== (altGecerli === ALT_EKSIK)) return false
    return ara === '' || gorselAramaMetni(s).includes(ara)
  })
}

/** Süzgece uyan bütün görsel satırlarının kimlikleri (yalnız kimlik; sıra ve sayfa yok). */
export function gorselKimlikleri(satirlar: readonly GorselSatiri[], durum: ListeDurumu): string[] {
  return gorselSuz(satirlar, durum).map((s) => s.id)
}

/** Adres durumunu (arama, süzgeçler, sıra, sayfa) bütün satırlara uygular ve istenen sayfayı döndürür. Sayfa toplamı aşarsa son sayfa verilir. */
export function gorselSayfasi(satirlar: readonly GorselSatiri[], durum: ListeDurumu, dil: Dil, boyut: number = GORSEL_BOYUT): GorselSayfasi {
  const suzulen = gorselSuz(satirlar, durum)
  const sira: Sira =durum.sira !== null && SIRALAR.includes(durum.sira.id) ? durum.sira : VARSAYILAN_SIRA
  const sirali = [...suzulen].sort((a, b) => karsilastir(a, b, sira, dil))

  const b = Math.max(1, boyut)
  const sonSayfa = Math.max(1, Math.ceil(sirali.length / b))
  const sayfa = Math.min(sonSayfa, Math.max(1, Math.trunc(durum.sayfa) || 1))
  return { satirlar: sirali.slice((sayfa - 1) * b, sayfa * b), toplam: sirali.length, sayfa, boyut: b }
}
