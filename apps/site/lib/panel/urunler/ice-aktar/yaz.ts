import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { urunKartiniOku } from '../kart-okuma'
import type { TeknikSatiri, UrunKarti } from '../kart-tipleri'
import { urunuEkle, urunuGuncelle } from '../yazma'
import type { YazmaHatasi } from '../yazma-tipleri'
import type { OnizlemeSonucu } from './onizleme'
import { YAZIM_PARCA_UST, type YazimHataKaydi, type YazimHatasi, type YazimRaporu, type YazimSatiri } from './yaz-tipleri'

/**
 * Ürünler içe aktarma yazma servisi (URN-409, Dilim B). Servis kalıbı: ilk parametre oturumlu istemci (kural 2); yönetici anahtarı ve modül düzeyinde istemci YOK.
 * Yazma yalnız `urunuEkle` ve `urunuGuncelle` üzerinden, yani `katalog_urun_ekle` ve `katalog_urun_guncelle` RPC'leriyle, SATIR SATIR yapılır (Katalog Q1:
 * `katalog_yukle` doğrudan çağrılmaz). Her çağrı RPC'de kiracı kilidi, kaynak sabiti (`panel`), iyimser kilit ve denetim tetiklerinden geçer; bu dosya o kuralları kopyalamaz.
 *
 * KURALLAR:
 *  - Kiracı kimliği parametredir ve çağıran onu YALNIZ oturum belirtecinden alır; `kiraciId` null ise hiçbir RPC çağrılmaz.
 *  - Ürünün kaynağı (panel / UnoPIM) ve `updated_at` damgası istemciden değil SUNUCUDA okunur; güncellemeden hemen önce okunan damga `p_beklenen_guncelleme` olarak gider (çakışma
 *    denetimi). Kaynağa göre yazılabilir alanlar burada da süzülür (UnoPIM: yalnız durum, D-3); asıl savunma `yazma-dogrulama.ts` beyaz listesidir.
 *  - Satır satır: sunucunun reddettiği satır hata listesine düşer, kalanı yazılır (F7). Parça sınırı `YAZIM_PARCA_UST`; aşan girdi hiç yazılmaz.
 *  - Dur kuralı: yetki hatasında ve art arda `ARDISIK_AG_UST` ağ hatasında kalan satırlar DENENMEZ ve `yazilmadi` olarak raporlanır (yarıda kalan aktarım hangi satırların yazıldığını söyler).
 *  - Hata ayrıntısı (RPC mesajı) dışarı çıkmaz; yalnız `YazimHatasi` kodu.
 */

export const ARDISIK_AG_UST = 3

export interface YazimSecenekleri {
  /** Her satırdan önce okunur; `true` ise kalan satırlar denenmez (istemci iptali, zaman aşımı). */
  readonly durdur?: () => boolean
}

/** Önizleme sonucunu satır numarası sırasıyla yazılacak satırlara çevirir (yeni seri satırı `seriId: null` ile gider: yazılamaz, sebep raporlanır). */
export function yazimSatirlari(o: Pick<OnizlemeSonucu, 'yeni' | 'guncel'>): YazimSatiri[] {
  const yeni = o.yeni.map((y): YazimSatiri => ({ tur: 'yeni', satirNo: y.satirNo, kod: y.kod, ad: y.ad, seriId: y.seriId }))
  const guncel = o.guncel.map((g): YazimSatiri => ({ tur: 'guncel', satirNo: g.satirNo, kod: g.kod, ad: g.ad, sitede: g.sitede, teknik: g.teknik }))
  return [...yeni, ...guncel].sort((a, b) => a.satirNo - b.satirNo)
}

function hataEsle(h: YazmaHatasi): YazimHatasi {
  switch (h.kod) {
    case 'dogrulama':
      return h.alanlar.sku === 'var' ? 'var' : 'dogrulama'
    case 'eski':
      return 'eski'
    case 'yok':
      return 'yok'
    case 'yetkisiz':
      return 'yetkisiz'
    case 'ag':
      return 'ag'
    case 'kayit-yapilamadi':
      return 'kayit'
  }
}

/** Kartta bulunan teknik anahtarın değerini, kartın kendi biçiminde (düz sayı, `[sayı, birim]`, metin) üretir; biçim uyuşmazsa `undefined` (yazılmaz). */
function teknikDegeri(satir: TeknikSatiri, yeni: number | string): unknown {
  const ham = satir.ham
  if (Array.isArray(ham)) {
    const birim: unknown = ham[1]
    return typeof yeni === 'number' && typeof birim === 'string' ? [yeni, birim] : undefined
  }
  if (typeof ham === 'number') return typeof yeni === 'number' ? yeni : undefined
  if (typeof ham === 'string') return String(yeni)
  return undefined
}

const ayniMi = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

interface GuncelHazirlik {
  readonly alanlar: Record<string, unknown>
  readonly atlananTeknik: number
}

/** Güncellenecek alanlar: yalnız DEĞİŞENLER gider. UnoPIM'de yalnız durum; elle eklenen üründe ad, durum ve kartta var olan teknik anahtarlar. */
function guncelAlanlari(s: Extract<YazimSatiri, { tur: 'guncel' }>, kart: UrunKarti): GuncelHazirlik {
  const alanlar: Record<string, unknown> = {}
  if (s.sitede !== null) {
    const durum = s.sitede ? 'yayinda' : 'taslak'
    if (kart.durum !== durum) alanlar.durum = durum
  }
  if (kart.kaynak !== 'panel') return { alanlar, atlananTeknik: 0 }
  if (s.ad !== null && s.ad !== kart.adTr) alanlar.ad_tr = s.ad

  const kartta = new Map(kart.teknik.map((t) => [t.anahtar, t]))
  const teknik: Record<string, unknown> = {}
  let atlanan = 0
  for (const [anahtar, deger] of Object.entries(s.teknik)) {
    const mevcut = kartta.get(anahtar)
    const yazilacak = mevcut === undefined ? undefined : teknikDegeri(mevcut, deger)
    if (yazilacak === undefined) atlanan += 1
    else if (!ayniMi(yazilacak, mevcut?.ham)) teknik[anahtar] = yazilacak
  }
  if (Object.keys(teknik).length > 0) alanlar.teknik = teknik
  return { alanlar, atlananTeknik: atlanan }
}

type Tek = { ok: true; islem: 'ekle' | 'guncelle' | 'degismez'; atlananTeknik: number } | { ok: false; hata: YazimHatasi }

async function tekSatirYaz(supabase: SupabaseClient<Database>, kiraciId: string, s: YazimSatiri): Promise<Tek> {
  if (s.tur === 'yeni') {
    // Seri açan işlev yok: yeni seri gerektiren satır yazılamaz (sebep görünür; satır dosyada kalır, serinin önce açılması gerekir).
    if (s.seriId === null) return { ok: false, hata: 'yeni-seri' }
    const sonuc = await urunuEkle(supabase, kiraciId, { sku: s.kod, aile_id: s.seriId, ad_tr: s.ad })
    return sonuc.ok ? { ok: true, islem: 'ekle', atlananTeknik: 0 } : { ok: false, hata: hataEsle(sonuc.hata) }
  }
  const okuma = await urunKartiniOku(supabase, kiraciId, s.kod)
  if (okuma.durum === 'yok') return { ok: false, hata: 'yok' }
  if (okuma.durum === 'yetkisiz') return { ok: false, hata: 'yetkisiz' }
  if (okuma.durum === 'olculemedi') return { ok: false, hata: 'ag' }
  const { alanlar, atlananTeknik } = guncelAlanlari(s, okuma.kart)
  if (Object.keys(alanlar).length === 0) return { ok: true, islem: 'degismez', atlananTeknik }
  const sonuc = await urunuGuncelle(supabase, kiraciId, s.kod, okuma.kart.guncelleme, alanlar)
  if (!sonuc.ok) return { ok: false, hata: hataEsle(sonuc.hata) }
  return { ok: true, islem: sonuc.islem === 'ekle' ? 'guncelle' : sonuc.islem, atlananTeknik }
}

/**
 * Bir parça satırı sırayla yazar. Hiçbir satır işlev dışına hata fırlatmaz: istisna `ag` sayılır. Dönen rapor her satırı sayar: yazılan, değişmeyen, hata ya da (durduysa) yazılmadı.
 */
export async function satirlariYaz(supabase: SupabaseClient<Database>, kiraciId: string | null, satirlar: readonly YazimSatiri[], secenek: YazimSecenekleri = {}): Promise<YazimRaporu> {
  const hatalar: YazimHataKaydi[] = []
  const yazilan: number[] = []
  let eklenen = 0
  let guncellenen = 0
  let degismeyen = 0
  let atlananTeknik = 0
  let durdu: YazimHatasi | null = kiraciId === null ? 'yetkisiz' : satirlar.length > YAZIM_PARCA_UST ? 'dogrulama' : null
  let ardisikAg = 0

  for (const s of satirlar) {
    if (durdu === null && secenek.durdur?.() === true) durdu = 'yazilmadi'
    if (durdu !== null) {
      hatalar.push({ satirNo: s.satirNo, kod: s.kod, hata: durdu === 'yetkisiz' || durdu === 'dogrulama' ? durdu : 'yazilmadi' })
      continue
    }
    let sonuc: Tek
    try {
      sonuc = await tekSatirYaz(supabase, kiraciId as string, s)
    } catch {
      sonuc = { ok: false, hata: 'ag' }
    }
    if (sonuc.ok) {
      ardisikAg = 0
      atlananTeknik += sonuc.atlananTeknik
      yazilan.push(s.satirNo)
      if (sonuc.islem === 'ekle') eklenen += 1
      else if (sonuc.islem === 'guncelle') guncellenen += 1
      else degismeyen += 1
      continue
    }
    hatalar.push({ satirNo: s.satirNo, kod: s.kod, hata: sonuc.hata })
    ardisikAg = sonuc.hata === 'ag' ? ardisikAg + 1 : 0
    if (sonuc.hata === 'yetkisiz') durdu = 'yetkisiz'
    else if (ardisikAg >= ARDISIK_AG_UST) durdu = 'yazilmadi'
  }
  return { eklenen, guncellenen, degismeyen, hatalar, atlananTeknik, yazilanSatirlar: yazilan }
}
