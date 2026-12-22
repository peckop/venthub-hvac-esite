'use client'

import { useEffect, useState } from 'react'
import type { SearchBoxGrup, SearchBoxSonuc } from '../ds/navigation/SearchBox'

/**
 * Başlık aramasının öneri okuması (TSR-133, URN-268): yazılan sorgu için `/api/arama/oneri` ucundan (URN-203, #3113)
 * ürünler (seriler) ve modeller istemcide okunur; DS `SearchBox` grupları olarak verilir. Gecikmeli (yazma bitince) ve iptal
 * edilebilir (yeni sorgu eskisini keser); 429/500/ağ hatası SESSİZdir: öneri çizilmez, Enter arama sayfasına gider.
 * Sorgu en az 2 harf (uç da böyle).
 */

/** Uç yanıtı (app/api/arama/oneri/route.ts `OneriYaniti`); yalnız bu dosyanın okuduğu alanlar. */
interface OneriYaniti {
  /** Uçtaki temizlenmiş sorgu; rakam varsa (model kodu) model grubu önde (prototip). */
  q?: string
  tur: { ad: string; adres: string | null; modelSayisi: number } | null
  urunler: { ad: string; modelSayisi: number; foto: string | null; adres: string | null }[]
  modeller: { ad: string; kod: string; seriAd: string; adres: string | null }[]
  /** AR-39 (eski önbellekli yanıtta yok olabilir). */
  belgeler?: { ad: string; marka: string; kapak: string | null; adres: string }[]
}

export interface AramaOneri {
  /** Sorgu için okunan öneriler; sorgu değişince eski yanıt gösterilmez (`null`). */
  gruplar: SearchBoxGrup[] | null
  /** Sorgu bir ürün türüyle eşleşirse en üstte tek vurgulu satır. */
  dogrudan: (SearchBoxSonuc & { seriler?: SearchBoxSonuc[] }) | undefined
}

const BEKLEME_MS = 200
const EN_AZ = 2
const SERI_AZAMI = 3
const MODEL_AZAMI = 4
const BELGE_AZAMI = 3
const DOGRUDAN_SERI_AZAMI = 4

function nModel(metin: Record<string, string>, n: number): string {
  return (metin['ds.n-model'] ?? '').replace('{n}', String(n))
}

/**
 * Uç yanıtını DS grup biçimine eşler (saf; test edilir). Adresi olmayan satır bağlantısız kalır.
 *
 * Kural prototipten (`_kart/katalog.js` `aramaKur`, satır 213-225; OPS 22 Aralık): sorgu bir ürün türüyle eşleşirse (doğrudan git) ÖTEKİ GRUPLAR YOK
 * ("B-2: doğrudan git varken öteki gruplar yok"), türün serileri doğrudan satırın altında listelenir; eşleşme yoksa gruplar: seriler (en çok 3), modeller
 * (en çok 4), belgeler (en çok 3). Sorguda rakam varsa (model kodu yazılıyor) model önde ve ilk model vurgulu, seri sonra, belgeler yok; rakam yoksa seri önde.
 */
export function oneriGruplari(yanit: OneriYaniti, metin: Record<string, string>): AramaOneri {
  const urunSatiri = (u: OneriYaniti['urunler'][number]): SearchBoxSonuc => ({
    ad: u.ad,
    alt: nModel(metin, u.modelSayisi),
    foto: u.foto,
    ...(u.adres === null ? {} : { href: u.adres }),
  })
  const tur = yanit.tur
  if (tur !== null) {
    const seriler = yanit.urunler.slice(0, DOGRUDAN_SERI_AZAMI).map((u) => ({ ...urunSatiri(u), alt: `${tur.ad} · ${nModel(metin, u.modelSayisi)}` }))
    return {
      gruplar: [],
      dogrudan: { ad: tur.ad, alt: nModel(metin, tur.modelSayisi), ...(tur.adres === null ? {} : { href: tur.adres }), ...(seriler.length > 0 ? { seriler } : {}) },
    }
  }
  const rakam = /\d/u.test(yanit.q ?? '')
  const seriGrubu: SearchBoxGrup[] =
    yanit.urunler.length === 0 ? [] : [{ seviye: 'seri', ad: metin['t.seriler'] ?? metin['tx.e_urunler'] ?? '', sinir: SERI_AZAMI, sonuclar: yanit.urunler.map(urunSatiri) }]
  const modelGrubu: SearchBoxGrup[] =
    yanit.modeller.length === 0
      ? []
      : [
          {
            seviye: 'model',
            ad: metin['t.modeller'] ?? '',
            sinir: MODEL_AZAMI,
            sonuclar: yanit.modeller.map((m, i) => ({
              ad: m.ad,
              alt: `${m.kod} · ${m.seriAd}`,
              ...(rakam && i === 0 ? { vurgu: true } : {}),
              ...(m.adres === null ? {} : { href: m.adres }),
            })),
          },
        ]
  const belgeler = rakam ? [] : (yanit.belgeler ?? [])
  const belgeGrubu: SearchBoxGrup[] =
    belgeler.length === 0
      ? []
      : [
          // AR-39: "Belgeler" grubu (ürün satırıyla aynı kalıp; ad "<katalog adı> · katalog", alt satır marka, solda kapak); en çok 3 satır.
          {
            seviye: 'seri',
            ad: metin['t.belgeler'] ?? '',
            sinir: BELGE_AZAMI,
            sonuclar: belgeler.map((b) => ({ ad: `${b.ad} · ${metin['ds.belge-katalog'] ?? ''}`.trimEnd(), alt: b.marka, foto: b.kapak, href: b.adres })),
          },
        ]
  return { gruplar: [...(rakam ? [...modelGrubu, ...seriGrubu] : [...seriGrubu, ...modelGrubu]), ...belgeGrubu], dogrudan: undefined }
}

function yaniMi(veri: unknown): veri is OneriYaniti {
  if (typeof veri !== 'object' || veri === null) return false
  const v = veri as Record<string, unknown>
  return Array.isArray(v.urunler) && Array.isArray(v.modeller)
}

export function useAramaOneri(sorgu: string, dil: 'TR' | 'EN', metin: Record<string, string>, etkin: boolean): AramaOneri {
  const [sonuc, setSonuc] = useState<{ q: string; oneri: AramaOneri } | null>(null)
  const q = sorgu.trim()
  useEffect(() => {
    if (!etkin || q.length < EN_AZ) return undefined
    const denetim = new AbortController()
    const zaman = setTimeout(() => {
      fetch(`/api/arama/oneri?q=${encodeURIComponent(q)}&lang=${dil.toLowerCase()}`, { signal: denetim.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((veri: unknown) => {
          if (yaniMi(veri)) setSonuc({ q, oneri: oneriGruplari(veri, metin) })
        })
        .catch(() => {
          /* sessiz: öneri yok, Enter arama sayfasına gider */
        })
    }, BEKLEME_MS)
    return () => {
      clearTimeout(zaman)
      denetim.abort()
    }
  }, [q, dil, metin, etkin])
  return etkin && q.length >= EN_AZ && sonuc?.q === q ? sonuc.oneri : { gruplar: null, dogrudan: undefined }
}
