import { sozluk } from '@/i18n'
import { menuGruplariYukle } from '@/lib/katalog/menu'
import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota/cozucu'
import { BulunamadiGovdesi, type BulunamadiGrup, type BulunamadiMetin, type BulunamadiYonleri } from './bulunamadi-govdesi'

/**
 * ALT-461: 404 gövdesinin sunucu bileşeni; iki yerden çizilir: `not-found.tsx` (sınır) ve `[...yakala]/page.tsx` (sunucu HTML'i için Suspense yedeği).
 * Neden iki yer: sayfadaki `notFound()` kabuk düzeyinde fırlayınca Next 16.5.1 boş bir `<html id="__next_error__">` belgesi basar ve gövde yalnız
 * tarayıcıda çizilir (ilk HTML'de h1 yoktu; `next dev`te çıplak bir sayfa da aynısını verdi). `Suspense` içinde fırlayan `notFound()` ise yedeği
 * (bu gövdeyi) ilk HTML'e basar.
 */
/** Bilinmeyen sayfa/grup/tür adresi: prototip Durum.dc.html `404` hâli (üç çıkış, grup çipleri); kabul ölçümü EK-1d, şartname ALT-370. */
const ANAHTARLAR = [
  'tx.e_nf1',
  'ds.genel-kapak-ust',
  'tx.e_nf2',
  'tx.e_anasayfa',
  'ds.konum-404',
  'tx.e_konumN',
  'ds.konum-gizli-seviyeler',
  'ds.bolumler',
  'ds.diger-n',
  'js.Aramayı kullanın',
  'ds.404-arama-ne',
  'ds.404-gruplar-ad',
  'ds.404-gruplar-ne',
  't.teklif-iste',
  'ds.404-teklif-ne',
  'ds.model-yok-h1',
  'ds.model-yok',
  'ds.sayfa-yok-b',
  't.urunler',
] as const

function sec(dil: Dil): Record<string, string> {
  const s = sozluk(dil) as Record<string, string>
  return Object.fromEntries(ANAHTARLAR.map((a) => [a, s[a] ?? '']))
}

/**
 * Modeli olan ürün grupları (prototip: `g.model > 0`; menü kurucusu sayısı 0 olanı zaten almaz). Katalog okuması düşerse 404 sayfası
 * DÜŞMEZ: çipsiz çizilir (menü okuması hata fırlatır, URN-254; burada bilerek yutulur, çünkü 404 yanıtının kendisi arızalanmamalı).
 */
async function gruplar(dil: Dil): Promise<BulunamadiGrup[]> {
  try {
    const liste = await menuGruplariYukle(dil)
    return liste.flatMap((g) => (g.href === undefined || (g.model ?? 0) <= 0 ? [] : [{ id: g.id, ad: g.ad, href: g.href }]))
  } catch {
    return []
  }
}

async function yonler(dil: Dil): Promise<BulunamadiYonleri['tr']> {
  return {
    urunler: rotaAdresi('kok', 'urunler', dil) ?? `/${dil}`,
    teklifIste: rotaAdresi('sabit', 'teklif-iste', dil) ?? `/${dil}`,
    gruplar: await gruplar(dil),
  }
}

export async function VitrinBulunamadiGovdesi() {
  const [tr, en] = await Promise.all([yonler('tr'), yonler('en')])
  const metin: BulunamadiMetin = { tr: sec('tr'), en: sec('en') }
  const yon: BulunamadiYonleri = { tr, en }
  return <BulunamadiGovdesi metin={metin} yonler={yon} />
}
