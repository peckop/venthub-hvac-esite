'use client'

import React from 'react'
import { useTeklifKalemleri } from '@/components/hesap/teklif-kalemleri'
import { SON_GEZILENLER, sonGezilenleriCoz, type SonGezilenUrun } from '@/lib/katalog/sayfa/son-gezilen'
import type { ListeKalemi } from '@/lib/teklif/liste-deposu'
import type { DestekBaglami } from './destek-istek'

/**
 * Destek formunun "Soruya eklenecek" kutusu (URN-352 A14; prototip `Destek.dc.html` `bag`/`bagVar`/`bagB`, satır 32 ve 83-85, 108).
 * Satırlar prototipteki sırada: sipariş (`?siparis=`), model (`?model=`, ad · kod), hat özeti, teklif listesi (kalem sayısı). Satır yoksa
 * kutu ÇİZİLMEZ (prototip `bagVar`: boş kutu yok). Kaldırma düğmesi prototipte yoktur, burada da yok.
 *
 * Veri kaynakları (kullanıcı verisi sunucuya gitmez, gönderim ucu yok; tek ağ okuması `?model=` varken katalog adı için, aşağıda):
 *  - sipariş ve model kodu: adres (`destekBaglaminiOku`, doğrulanmış kimlik);
 *  - model adı: önce KATALOGDAN (`useKatalogModeli`, `/api/arama/oneri`; İşlevsel izne bağlı değildir, zorunlu işlev), o yoksa "son baktıklarınız"
 *    kaydından (`vh-son-gez`, yalnız İşlevsel açıkken okunur), sonra teklif listesi satırından çözülür; o dilde ad yoksa başka dilin adı
 *    ÖDÜNÇ ALINMAZ (kural 7), yalnız kod yazılır (ad uydurulmaz);
 *  - teklif listesi: `vh-liste` (kalem sayısı).
 * "Hattınız" satırı (prototip `hesapOzet`): sitede o özeti tutan bir kaynak YOK (kabuk ya da hesap tarafı sağlamıyor); uydurulmaz, çizilmez.
 */
export interface DestekBaglamMetni {
  /** `tx.e_soruyaEklenecekN` */
  baslik: string
  /** `ds.destek-siparis` ("Sipariş: ") */
  siparis: string
  /** `ds.destek-model` ("Model: ") */
  model: string
  /** `t.teklif-listesi-2` ("Teklif listesi: ") */
  liste: string
  /** `t.kalem` (" kalem") */
  kalem: string
}

export type BaglamDil = 'tr' | 'en'

/** Kodun o dildeki adı: önce son bakılanlar, sonra teklif listesi; o dilde ad yoksa `null` (başka dilin adı ödünç alınmaz). */
export function modelAdiBul(sku: string, dil: BaglamDil, sonGezilenler: readonly SonGezilenUrun[], kalemler: readonly ListeKalemi[] | null): string | null {
  const gezilen = sonGezilenler.find((u) => u.sku === sku)
  const a = gezilen === undefined ? null : dil === 'en' ? gezilen.adlar.en : gezilen.adlar.tr
  if (a !== null) return a
  const kalem = kalemler?.find((k) => k.sku === sku)
  const b = kalem === undefined ? null : dil === 'en' ? kalem.ad_en : kalem.ad_tr
  return b !== null && b !== '' ? b : null
}

/** Adresteki `?model=` kodunun katalogdaki karşılığı (o dilin adı ve serisinin kodu); kullanıcının izni ya da kaydı gerekmez (ALT-488). */
export interface KatalogModeli {
  ad: string
  seriKodu: string
}

/**
 * `?model=` kodunun adını ve seri kodunu katalogdan okur: var olan arama önerisi ucu (`/api/arama/oneri`), kodla tam eşleşen satır. Model yoksa İSTEK ATILMAZ
 * (sayfa statik kalır); uç hata verir, ağ yoksa ya da satır bulunamazsa `null` (çağıran yalnız kodu yazar, ad uydurulmaz). Sonuç yalnız aynı kod ve dil için geçerlidir.
 */
export function useKatalogModeli(model: string | null, dil: BaglamDil): KatalogModeli | null {
  const anahtar = model === null ? null : `${dil}|${model}`
  const [sonuc, sonucYaz] = React.useState<{ anahtar: string; deger: KatalogModeli } | null>(null)
  React.useEffect(() => {
    if (model === null || anahtar === null) return
    const iptal = new AbortController()
    const adres = `/api/arama/oneri?${new URLSearchParams({ q: model, lang: dil }).toString()}`
    fetch(adres, { signal: iptal.signal })
      .then((y) => (y.ok ? (y.json() as Promise<unknown>) : null))
      .then((govde) => {
        const deger = govde === null ? null : tamEslesenModel(govde, model)
        if (deger !== null) sonucYaz({ anahtar, deger })
      })
      .catch(() => {
        // Ağ yok ya da uç düştü: bugünkü davranış (yalnız kod); sessiz kalır, form bundan etkilenmez.
      })
    return () => iptal.abort()
  }, [model, dil, anahtar])
  return sonuc !== null && sonuc.anahtar === anahtar ? sonuc.deger : null
}

/** Uç yanıtı güvenilmez girdidir: `modeller` içinde kodu tam eşleşen, adı ve seri kodu dolu metin olan ilk satır. */
function tamEslesenModel(govde: unknown, model: string): KatalogModeli | null {
  if (typeof govde !== 'object' || govde === null) return null
  const modeller = (govde as { modeller?: unknown }).modeller
  if (!Array.isArray(modeller)) return null
  for (const m of modeller as unknown[]) {
    if (typeof m !== 'object' || m === null) continue
    const { kod, ad, seriKodu } = m as Record<string, unknown>
    if (kod === model && typeof ad === 'string' && ad.trim() !== '' && typeof seriKodu === 'string' && seriKodu.trim() !== '') return { ad, seriKodu }
  }
  return null
}

/** Kutunun satırları (prototip `bag`, `filter(Boolean)`): sipariş, model, teklif listesi sırasıyla; boş satır yok. */
export function baglamSatirlari(
  baglam: DestekBaglami,
  dil: BaglamDil,
  metin: DestekBaglamMetni,
  sonGezilenler: readonly SonGezilenUrun[],
  kalemler: readonly ListeKalemi[] | null,
  katalog: KatalogModeli | null = null,
): string[] {
  const satirlar: string[] = []
  if (baglam.siparis !== null) satirlar.push(metin.siparis + baglam.siparis)
  if (baglam.model !== null) {
    const ad = katalog?.ad ?? modelAdiBul(baglam.model, dil, sonGezilenler, kalemler)
    satirlar.push(metin.model + (ad === null ? baglam.model : `${ad} \u00B7 ${baglam.model}`))
  }
  if (kalemler !== null && kalemler.length > 0) satirlar.push(metin.liste + String(kalemler.length) + metin.kalem)
  return satirlar
}

const SUNUCU_ANLIGI = ''

/** "Son baktıklarınız" kaydı (tarayıcıda): sunucu ve ilk istemci çizimi boştur (hidrasyon); depo bağlandıktan sonra okunur, değişince çağıran yenilenir. */
export function useSonGezilenler(): SonGezilenUrun[] {
  const ham = React.useSyncExternalStore(SON_GEZILENLER.abone, SON_GEZILENLER.oku, () => SUNUCU_ANLIGI)
  return React.useMemo(() => sonGezilenleriCoz(ham), [ham])
}

export function DestekBaglamKutusu({ baglam, dil, metin, katalog = null }: { baglam: DestekBaglami; dil: BaglamDil; metin: DestekBaglamMetni; katalog?: KatalogModeli | null }) {
  const kimlik = React.useId()
  const sonGezilenler = useSonGezilenler()
  const kalemler = useTeklifKalemleri()
  const satirlar = baglamSatirlari(baglam, dil, metin, sonGezilenler, kalemler, katalog)
  if (satirlar.length === 0) return null
  return (
    <div
      role="group"
      aria-labelledby={kimlik}
      data-destek="baglam"
      className="flex flex-col"
      style={{
        gap: 'var(--bosluk-6)',
        padding: 'var(--bosluk-12) var(--bosluk-14)',
        background: 'hsl(var(--surface-subtle))',
        border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
        borderLeft: 'var(--cizgi-kalin) solid hsl(var(--brand-cyan))',
        borderRadius: 'var(--radius-kart)',
      }}
    >
      <span id={kimlik} style={{ fontSize: 'var(--size-caption)', fontWeight: 600, letterSpacing: '0.08em', color: 'hsl(var(--brand-cyan-ink))' }}>
        {metin.baslik}
      </span>
      {satirlar.map((s) => (
        <span key={s} data-destek="baglam-satir" style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5, fontVariantNumeric: 'tabular-nums' }}>
          {s}
        </span>
      ))}
    </div>
  )
}
