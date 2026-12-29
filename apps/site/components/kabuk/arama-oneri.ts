'use client'

import { useEffect, useState } from 'react'
import { SON_GEZILENLER } from '@/lib/katalog/sayfa/son-gezilen'
import type { SearchBoxGrup, SearchBoxSonuc } from '../ds/navigation/SearchBox'
import { islevselDepolamasi } from './cerez-kayit'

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
  urunler: { ad: string; modelSayisi: number; foto: string | null; adres: string | null; tur?: string }[]
  modeller: { ad: string; kod: string; seriAd: string; adres: string | null }[]
  /** AR-39 (eski önbellekli yanıtta yok olabilir). */
  belgeler?: { ad: string; marka: string; kapak: string | null; adres: string }[]
  markalar?: { ad: string; logo?: string; href?: string }[]
  gruplar?: { ad: string; modelSayisi: number; foto?: string; href?: string }[]
  turler?: { ad: string; modelSayisi: number; foto?: string; href?: string }[]
  sayfalar?: { anahtar: string; href: string }[]
  sss?: { ad: string; alt: string; href?: string }[]
  bunuMu?: { ad: string; q: string } | null
  gevsek?: { q: string; q2: string } | null
}

export interface AramaOneri {
  /** Sorgu için okunan öneriler; sorgu değişince eski yanıt gösterilmez (`null`). */
  gruplar: SearchBoxGrup[] | null
  /** Sorgu bir ürün türüyle eşleşirse en üstte tek vurgulu satır. */
  dogrudan: (SearchBoxSonuc & { seriler?: SearchBoxSonuc[] }) | undefined
  /** Sonuçsuz sorguda yazım düzeltmesi (prototip F-1) ve gevşetme notu (F-2). */
  bunuMu?: { ad: string; q: string }
  uyari?: { q: string; q2: string }
}

const BEKLEME_MS = 200
const EN_AZ = 2
const SERI_AZAMI = 3
const MODEL_AZAMI = 4
const BELGE_AZAMI = 3
const MARKA_AZAMI = 3
const GRUP_AZAMI = 2
const TUR_AZAMI = 3
const SAYFA_AZAMI = 4
const SSS_AZAMI = 3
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
 * Tam sıra (OPS 22 Aralık, aramaKur 256-287): markalar (3, logo) · ürün grupları (2) · ürün türleri (3) · seriler (3, ilki vurgulu) · modeller (4) ·
 * sayfalar (4) · SSS (3, soru + tür adı, tür sayfasına; OPS-812) · belgeler (3). Verisi olmayan grup çizilmez.
 */
export function oneriGruplari(yanit: OneriYaniti, metin: Record<string, string>): AramaOneri {
  const urunSatiri = (u: OneriYaniti['urunler'][number]): SearchBoxSonuc => ({
    ad: u.ad,
    // Prototip satS: seri satırı alt yazısı "<tür adı> · N model" (URN-372); tür yoksa yalnız sayı.
    alt: u.tur === undefined || u.tur === '' ? nModel(metin, u.modelSayisi) : `${u.tur} · ${nModel(metin, u.modelSayisi)}`,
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
  const kategoriSatiri = (k: { ad: string; modelSayisi: number; foto?: string; href?: string }): SearchBoxSonuc => ({
    ad: k.ad,
    alt: nModel(metin, k.modelSayisi),
    ...(k.foto === undefined ? {} : { foto: k.foto }),
    ...(k.href === undefined ? {} : { href: k.href }),
  })
  const oncekiGruplar: SearchBoxGrup[] = [
    ...((yanit.markalar ?? []).length === 0
      ? []
      : [{ seviye: 'urun-grubu' as const, ad: metin['t.markalar'] ?? '', sinir: MARKA_AZAMI, sonuclar: (yanit.markalar ?? []).map((m) => ({ ad: m.ad, ...(m.logo === undefined ? {} : { foto: m.logo }), ...(m.href === undefined ? {} : { href: m.href }) })) }]),
    ...((yanit.gruplar ?? []).length === 0 ? [] : [{ seviye: 'urun-grubu' as const, ad: metin['t.urun-gruplari-2'] ?? '', sinir: GRUP_AZAMI, sonuclar: (yanit.gruplar ?? []).map(kategoriSatiri) }]),
    ...((yanit.turler ?? []).length === 0 ? [] : [{ seviye: 'urun-turu' as const, ad: metin['ds.urun-turleri'] ?? '', sinir: TUR_AZAMI, sonuclar: (yanit.turler ?? []).map(kategoriSatiri) }]),
  ]
  const sayfaGrubu: SearchBoxGrup[] =
    (yanit.sayfalar ?? []).length === 0
      ? []
      : [{ seviye: 'urun-grubu', ad: metin['ds.arama-sayfalar'] ?? '', sinir: SAYFA_AZAMI, sonuclar: (yanit.sayfalar ?? []).map((s) => ({ ad: metin[s.anahtar] ?? '', href: s.href })) }]
  const sssGrubu: SearchBoxGrup[] =
    (yanit.sss ?? []).length === 0
      ? []
      : [{ seviye: 'urun-grubu', ad: metin['t.sss'] ?? '', sinir: SSS_AZAMI, sonuclar: (yanit.sss ?? []).map((x) => ({ ad: x.ad, alt: x.alt, ...(x.href === undefined ? {} : { href: x.href }) })) }]
  const seriGrubu: SearchBoxGrup[] =
    yanit.urunler.length === 0 ? [] : [{ seviye: 'seri', ad: metin['t.seriler'] ?? metin['tx.e_urunler'] ?? '', sinir: SERI_AZAMI, sonuclar: yanit.urunler.map((u, i) => ({ ...urunSatiri(u), ...(!rakam && i === 0 ? { vurgu: true } : {}) })) }]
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
  const gruplar = [...oncekiGruplar, ...(rakam ? [...modelGrubu, ...seriGrubu] : [...seriGrubu, ...modelGrubu]), ...sayfaGrubu, ...sssGrubu, ...belgeGrubu]
  return {
    gruplar,
    dogrudan: undefined,
    ...(yanit.bunuMu ? { bunuMu: yanit.bunuMu } : {}),
    ...(yanit.gevsek ? { uyari: yanit.gevsek } : {}),
  }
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

/** "{ad}" gibi yer tutucuları doldurur (sözlük metni). */
export function yerTutucuDoldur(sablon: string, degerler: Readonly<Record<string, string>>): string {
  return Object.entries(degerler).reduce((m, [k, v]) => m.split(`{${k}}`).join(v), sablon)
}

const SON_ARAMA_ANAHTARI = 'vh-son-arama'
const SON_ARAMA_EN_COK = 8
const SON_BAKILAN_EN_COK = 3

/**
 * Boş kutuda "Son aramalar" (prototip `vh-son-arama`, en çok 8; bu cihazda). Depo yoksa ya da bozuksa boş liste. Kayıt İŞLEVSEL çerez grubundandır
 * (ALT-488): varsayılan depo tek geçittir (`islevselDepolamasi`), İşlevsel kapalıyken ne yazılır ne okunur.
 */
export function sonAramalariOku(depo: Pick<Storage, 'getItem'> | null = islevselDepolamasi()): string[] {
  try {
    const ham: unknown = JSON.parse(depo?.getItem(SON_ARAMA_ANAHTARI) ?? '[]')
    return Array.isArray(ham) ? ham.filter((x): x is string => typeof x === 'string' && x.trim() !== '').slice(0, SON_ARAMA_EN_COK) : []
  } catch {
    return []
  }
}

export function sonAramaKaydet(q: string, depo: Pick<Storage, 'getItem' | 'setItem'> | null = islevselDepolamasi()): void {
  const temiz = q.trim()
  if (temiz === '' || depo === null) return
  try {
    const yeni = [temiz, ...sonAramalariOku(depo).filter((x) => x.toLocaleLowerCase('tr-TR') !== temiz.toLocaleLowerCase('tr-TR'))].slice(0, SON_ARAMA_EN_COK)
    depo.setItem(SON_ARAMA_ANAHTARI, JSON.stringify(yeni))
  } catch {
    /* depo kapalı: son arama tutulmaz */
  }
}

export function sonAramalariTemizle(depo: Pick<Storage, 'setItem'> | null = islevselDepolamasi()): void {
  try {
    depo?.setItem(SON_ARAMA_ANAHTARI, '[]')
  } catch {
    /* depo kapalı */
  }
}

/** Boş kutuda "Son baktıklarınız" (ilk 3; prototip C-1): ürün sayfasında gezilen modeller. */
export function sonBakilanSatirlari(dil: 'TR' | 'EN'): SearchBoxSonuc[] {
  const en = dil === 'EN'
  return SON_GEZILENLER.al()
    .slice(0, SON_BAKILAN_EN_COK)
    .map((k) => {
      const href = (en ? (k.adresler.en ?? k.adresler.tr) : (k.adresler.tr ?? k.adresler.en)) ?? undefined
      return { ad: (en ? k.adlar.en : k.adlar.tr) ?? k.sku, alt: k.sku, ...(k.gorsel === undefined ? {} : { foto: k.gorsel }), ...(href === undefined ? {} : { href }) }
    })
}
