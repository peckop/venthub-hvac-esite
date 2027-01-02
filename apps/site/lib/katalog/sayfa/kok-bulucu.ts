import type { GrupIcerigi } from './grup'
import { bulucuPaketi, onGecer, type BulucuHesabi, type GrupBulucuPaketi } from './grup-bulucu'
import type { GrupBulucuVerisi } from './grup-bulucu-veri'

/**
 * Ürünler kökü "Ürün bulucu" (URN-314, UK-9..11, 18, 21; prototip `Urunler.dc.html:20-23`, `katalog.js` `bulucu.kurIs` 505-545): grup sayfasındaki
 * bulucunun (URN-258) AYNI kuralı, bütün grupların türleri ve modelleriyle. Yeni kural yazılmadı: gruplar tek birleşik "grup"ta toplanır ve
 * `bulucuPaketi`/`bulucuHesapla` aynen çalışır (prototipte de `kurIs` kökte `turlerG`'ye tüm grupların türlerini verir). SAF: okuma yok.
 *
 * Birleşik grubun adı/kodu yoktur (bulucu başlığı kök için `ds.bul-is-b`); her türün hangi gruba bağlı olduğu `turGrup` ile taşınır
 * (bulucuda işin grubu, sonuç bölümlerinde grup adı). Veri olmayan (modeli ya da koşulu olmayan) tür bulucuya girmez, uydurma yoktur.
 */

export interface KokBulucuGrubu {
  id: string
  ad: string
}

export interface KokBulucuPaketi {
  paket: GrupBulucuPaketi
  /** Tür kimliği → bağlı olduğu grup. */
  turGrup: Record<string, KokBulucuGrubu>
  /** İş kimliği → grup kimliği (bulucuda işin grup başlığı); grubu çözülemeyen iş yoktur. */
  isGrup: Record<string, string>
  /** Gruplar, kökteki sırayla (`n`: grubun model sayısı). */
  gruplar: Array<KokBulucuGrubu & { n: number }>
}

/**
 * Bulucu hesabının çip/kart girdisini kök için uyarlar (prototip `kurIs`): iş kartları işin grubuna göre gruplanır, grubu çözülemeyen iş çizilmez,
 * grup başlıkları yalnız iş içeren gruplardan. Sunucu (seçimsiz ilk çizim) ve istemci (seçimli hesap) AYNI işlevi kullanır.
 */
export function kokBulucuProps(k: Pick<KokBulucuPaketi, 'isGrup' | 'gruplar'>, p: BulucuHesabi['props']): BulucuHesabi['props'] {
  const grupluIs = p.isler?.flatMap((i) => (k.isGrup[i.id] === undefined ? [] : [{ ...i, grup: k.isGrup[i.id] ?? i.grup }])) ?? []
  const kullanilan = new Set(grupluIs.map((i) => i.grup))
  return {
    ...p,
    gruplar: k.gruplar.filter((g) => kullanilan.has(g.id)).map((g) => ({ id: g.id, ad: g.ad, n: g.n })),
    isler: grupluIs,
    hizli: (p.hizli ?? []).flatMap((i) => (k.isGrup[i.id] === undefined ? [] : [{ ...i, grup: k.isGrup[i.id] ?? i.grup }])),
  }
}

/** Gruplardan tek birleşik grup: türler ve modeller art arda, sayımlar toplanır; süzgeç ve koşul kodu için gereken her alan korunur. */
export function birlesikGrup(gruplar: readonly GrupIcerigi[]): GrupIcerigi {
  const ilk = gruplar[0]
  const turler = gruplar.flatMap((g) => g.turler)
  const turAdlari = Object.fromEntries(gruplar.flatMap((g) => Object.entries(g.turAdlari)))
  return {
    id: 'kok',
    kod: 'kok',
    ad: '',
    tanim: null,
    turSayisi: turler.length,
    modelSayisi: gruplar.reduce((t, g) => t + g.modelSayisi, 0),
    turler,
    ilgili: [],
    modeller: gruplar.flatMap((g) => g.modeller),
    sutunlar: ilk?.sutunlar ?? [],
    turAdlari,
    sss: [],
  }
}

/**
 * Kök bulucu paketi; veri yoksa ya da bulucu eşiği (≥2 iş, ≥2 tür) aşılmıyorsa `null` (bölüm çizilmez, yalnız grup kartları kalır).
 * `adres`: süzülemeyen işin hedef adresi (sunucuda rota tablosundan).
 */
export function kokBulucuPaketi(
  gruplar: readonly GrupIcerigi[],
  veri: GrupBulucuVerisi | null,
  dil: 'tr' | 'en',
  adres: (tur: 'kategori' | 'uygulama' | 'aile', kimlik: string) => string | null,
): KokBulucuPaketi | null {
  const dolu = gruplar.filter((g) => g.modelSayisi > 0 && g.turler.length > 0)
  if (dolu.length === 0) return null
  const paket = bulucuPaketi(birlesikGrup(dolu), veri, dil, adres)
  if (paket === null) return null
  const turGrup: Record<string, KokBulucuGrubu> = {}
  const kodGrup = new Map<string, string>()
  for (const g of dolu) {
    for (const t of g.turler) {
      turGrup[t.id] = { id: g.id, ad: g.ad }
      if (!kodGrup.has(t.kod)) kodGrup.set(t.kod, g.id)
    }
  }
  // Prototip `kurIs` (katalog.js:691-692): işin grubu = işin İLK MODELİNİN türünün grubu (`U[isM[I.id][0]].d`; `isModeller` hedefleri sırayla gezer, ön süzgeçten geçen ilk model kazanır);
  // süzülemeyen işte ana türünün grubu. İlk hedefin ön süzgeçten geçen modeli yoksa sıradaki hedefe geçilir (ATEX: eksenel ve santrifüj ATEX'li modeli yoksa grup, ATEX'li
  // modeli olan asit dayanımlı türün grubudur, ilk hedef türün grubu "Ticari" değil; URN-406 madde 4). Hiçbir hedefte model yoksa eski kural: ilk hedefin ya da ana türün grubu.
  const isGrup: Record<string, string> = {}
  for (const i of veri?.isler ?? []) {
    let grup: string | undefined
    if (i.yonlendir === undefined) {
      for (const [kod, on] of i.hedef) {
        const ilk = paket.modeller.find((m) => m.k === kod && onGecer(on, m))
        if (ilk !== undefined) {
          grup = turGrup[ilk.t]?.id
          break
        }
      }
    }
    if (grup === undefined) {
      const kodlar = i.yonlendir === undefined ? i.hedef.map(([kod]) => kod) : i.yonlendir.anaTurler
      grup = kodlar.map((k) => kodGrup.get(k)).find((x) => x !== undefined)
    }
    if (grup !== undefined) isGrup[i.id] = grup
  }
  return { paket, turGrup, isGrup, gruplar: dolu.map((g) => ({ id: g.id, ad: g.ad, n: g.modelSayisi })) }
}
