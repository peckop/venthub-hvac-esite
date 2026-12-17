import type { Dil } from '@/lib/dil'
import type {
  KatalogAile,
  KatalogAileUygulama,
  KatalogBolumKalemi,
  KatalogMahal,
  KatalogMahalParcasi,
  KatalogModelOzet,
  KatalogUygulamaAlani,
  KatalogUygulamaBolumu,
} from '@/lib/services/katalog/tipler'
import { seriElenirMi, seritUrunleri, type SeriAdayi, type SecilenUrun } from './anasayfa'
import { dilAdi } from './icerik'

/**
 * Ana sayfa mahal seçimi (URN-212 D3) SAF kurucusu: DB satırlarını alır, "hangi mahalde hangi bölüm, hangi şerit, hangi kartlar" sorusunu
 * yanıtlar; sorgu atmaz, çizmez. Prototip: `Vitrin-ERP/templates/anasayfa/AnaSayfa.dc.html` (satır 113-116, 175-181) ve `_kart/katalog.js`
 * `alan` (satır 560-577). Her kural prototipteki satırına dayanır:
 *  - Bölümün serileri (`KT.alan`, katalog.js:563-575): `kural` (etiket + tür) kümesi ∪ elle eklenen (`icerik` `tür:seri`) − `cikar`; modeli olmayan
 *    seri çizilmez; model sayısına göre çoktan aza. DB karşılığı: etiket = `katalog_aile_uygulama` (seri ↔ alan kodu), `kural_etiket` = alan kodu,
 *    `kural_tur` = kategori kodları, kalem = `uygulama_bolum_kalemi` (`haric` = `cikar`).
 *  - Bir mahalde aynı tür bir kez (AnaSayfa.dc.html:179 `turGor`): bölümün türlerinin HEPSİ daha önce görülmüşse bölüm düşer. (Bu yüzden banyo-tuvalet
 *    mekânında `wc`, yaşam-çalışma alanında ticari ısı geri kazanım ve otoparkta duman tahliyesi görünmez.)
 *  - Şerit (AnaSayfa.dc.html:175 `seritSec`, `seritUrunleri`): fotoğraflı seri/model önce, her seriden sırayla bir model, en çok 10 kart; en az 2 kart
 *    (`L.length >= 2`). Aynı model bir mahalin iki şeridinde tekrarlanmaz (`kul`). Bu yüzden aynı bölüm farklı mahalde farklı kart sırası gösterebilir.
 *  - Sıra: `uygulama_mahal_parca.sira`.
 *
 * VERİ AÇIĞI (16 Aralık canlı ölçüm, KATALOG'a rapor): prototipte `icerik` çıplak kategori kodları (`smoke-exhaust-fans`, `merkezi-egzoz`, `axial-industrial-fans`...)
 * ve `cikar` ("duct-fans:vortice-radon-range-circular") paket dönüşümünde (`katalog-m2-paket-kurallar.mjs`) `kural_tur`a ve `haric` kaleme YAZILMADI: kuralı
 * olmayan 8 bölümün (`duman`, `genel-egzoz`, `radyal`, `hucreli`, `tavan`, `havalandirma`, `duman-tahliyesi`, `merkezi-egzoz`) `kural_tur`u boş, `haric` kalem 0.
 * Bu modül veriyi uydurmaz: `kural_etiket` boş + `kural_tur` dolu ise o kategorilerin TÜM serileri (prototip: çıplak tür kodu); ikisi de boşsa ve alanda bunun gibi
 * TEK bölüm varsa kardeş bölümlerin sahiplenmediği etiketli seriler (köprü kuralı, Merkezi egzoz için doğru sonuç verir); birden çok kuralsız bölüm varsa
 * hangisinin hangi kategori olduğu bilinemez ve hiçbiri çizilmez (boş kutu yok; tahminle yanlış seri gösterilmez). Veri düzelince bu dallar kendiliğinden devre dışı kalır.
 */

/** Şerit başına en az kart (prototip `L.length >= 2`). */
export const MAHAL_SERIT_KART_EN_AZ = 2

export interface KategoriBilgisi {
  kod: string
  /** Kategorinin kök kategorisinin kodu (aksesuar elemesi: `ak` ile başlayan kök). */
  kokKod: string
}

/** Mahal seçiminin ham girdisi: servislerin döndürdüğü yayındaki satırlar. */
export interface MahalDunyasi {
  mahaller: readonly KatalogMahal[]
  parcalar: readonly KatalogMahalParcasi[]
  bolumler: readonly KatalogUygulamaBolumu[]
  kalemler: readonly KatalogBolumKalemi[]
  alanlar: readonly Pick<KatalogUygulamaAlani, 'id' | 'kod'>[]
  etiketler: readonly Pick<KatalogAileUygulama, 'aile_id' | 'alan_id'>[]
  /** Yayındaki tüm seriler; sıra (sıra, kod) korunur ve eşit model sayısında bölüm sırasını belirler. */
  aileler: readonly KatalogAile[]
  /** `kategori_id` -> kod ve kök kod. */
  kategoriler: ReadonlyMap<string, KategoriBilgisi>
}

export interface MahalSeridi {
  /** DOM kimliği: `as-m-<alan kodu>-<bölüm kodu>` (prototip `as-m-<alan>-<bölüm>`). */
  id: string
  ad: string
  secilen: SecilenUrun[]
}

export interface MahalSecimi {
  seritler: MahalSeridi[]
}

const bosMu = (deger: string | null): boolean => deger === null || deger.trim() === ''

interface BolumSerileri {
  bolum: KatalogUygulamaBolumu
  alanKod: string
  /** Bölümün serileri, yayındaki seri sırasında (model sayısına göre sıralama modeller bilinince yapılır). */
  aileler: KatalogAile[]
}

/** Bölümlerin seri kümeleri (modelsiz). Girdileri değiştirmez. */
function bolumSeriKumeleri(d: MahalDunyasi): Map<string, BolumSerileri> {
  const alanKodu = new Map(d.alanlar.map((a) => [a.id, a.kod] as const))
  const etiketler = new Map<string, Set<string>>()
  for (const e of d.etiketler) {
    const kod = alanKodu.get(e.alan_id)
    if (kod === undefined) continue
    const kume = etiketler.get(e.aile_id) ?? new Set<string>()
    kume.add(kod)
    etiketler.set(e.aile_id, kume)
  }
  const kategoriKodu = (aile: KatalogAile): string => d.kategoriler.get(aile.kategori_id)?.kod ?? ''
  const ekleKalemi = new Map<string, Set<string>>()
  const haricKalemi = new Map<string, Set<string>>()
  for (const k of d.kalemler) {
    const hedef = k.haric ? haricKalemi : ekleKalemi
    const kume = hedef.get(k.bolum_id) ?? new Set<string>()
    kume.add(k.aile_id)
    hedef.set(k.bolum_id, kume)
  }

  const kuralsizMi = (b: KatalogUygulamaBolumu): boolean => bosMu(b.kural_etiket) && b.kural_tur.length === 0 && (ekleKalemi.get(b.id)?.size ?? 0) === 0
  const alandakiBolumler = new Map<string, KatalogUygulamaBolumu[]>()
  for (const b of d.bolumler) alandakiBolumler.set(b.alan_id, [...(alandakiBolumler.get(b.alan_id) ?? []), b])

  const sonuc = new Map<string, BolumSerileri>()
  for (const b of d.bolumler) {
    const alanKod = alanKodu.get(b.alan_id)
    if (alanKod === undefined) continue
    const turler = new Set(b.kural_tur)
    const uye = new Set<string>()
    const etiketli = bosMu(b.kural_etiket) ? null : (b.kural_etiket ?? '').trim()
    const kardesler = alandakiBolumler.get(b.alan_id) ?? []
    const koprudenMi = kuralsizMi(b) && kardesler.filter(kuralsizMi).length === 1
    const sahipli = new Set(kardesler.flatMap((k) => k.kural_tur))
    for (const aile of d.aileler) {
      const kod = kategoriKodu(aile)
      if (etiketli !== null) {
        if (turler.has(kod) && (etiketler.get(aile.id)?.has(etiketli) ?? false)) uye.add(aile.id)
      } else if (turler.size > 0) {
        if (turler.has(kod)) uye.add(aile.id)
      } else if (koprudenMi && (etiketler.get(aile.id)?.has(alanKod) ?? false) && !sahipli.has(kod)) {
        uye.add(aile.id)
      }
      if (ekleKalemi.get(b.id)?.has(aile.id) ?? false) uye.add(aile.id)
    }
    const haric = haricKalemi.get(b.id)
    sonuc.set(b.id, { bolum: b, alanKod, aileler: d.aileler.filter((a) => uye.has(a.id) && !(haric?.has(a.id) ?? false)) })
  }
  return sonuc
}

/** Parçaları mahala göre gruplar; sıra `sira`, eşitse parça kimliği (kararlı). */
function parcalarMahalaGore(d: MahalDunyasi): Map<string, string[]> {
  const sirali = [...d.parcalar].sort((a, b) => a.sira - b.sira || a.id.localeCompare(b.id))
  const sonuc = new Map<string, string[]>()
  for (const p of sirali) sonuc.set(p.mahal_id, [...(sonuc.get(p.mahal_id) ?? []), p.bolum_id])
  return sonuc
}

/**
 * Hiç şeride aday olabilecek serilerin kimlikleri (sıralı, tekil): yalnız bir mahalin parçası olan bölümlerin serileri ve yedek/aksesuar/kasa elemesinden
 * geçenler. Yükleyici yalnız bunların modellerini okur (katalogun tamamı değil).
 */
export function mahalAileKimlikleri(d: MahalDunyasi): string[] {
  const kumeler = bolumSeriKumeleri(d)
  const kullanilan = new Set(d.parcalar.map((p) => p.bolum_id))
  const kimlikler = new Set<string>()
  for (const [bolumId, kume] of kumeler) {
    if (!kullanilan.has(bolumId)) continue
    for (const aile of kume.aileler) {
      const kategori = d.kategoriler.get(aile.kategori_id)
      if (kategori === undefined || seriElenirMi(kategori.kokKod, kategori.kod, aile.kod)) continue
      kimlikler.add(aile.id)
    }
  }
  return [...kimlikler].sort()
}

/**
 * Her mahal için şeritler (anahtar: mahal kodu). `modeller`: seri kimliği -> yayındaki modeller (yalnız `mahalAileKimlikleri` kadarı okunmuş olabilir; eksik
 * seri 0 model sayılır ve çizilmez). `fotografli`: model fotoğrafı olan model kimlikleri.
 */
export function mahalSecimleri(
  d: MahalDunyasi,
  dil: Dil,
  modeller: ReadonlyMap<string, readonly KatalogModelOzet[]>,
  fotografli: ReadonlySet<string>,
): Map<string, MahalSecimi> {
  const kumeler = bolumSeriKumeleri(d)
  const parcalar = parcalarMahalaGore(d)
  const sonuc = new Map<string, MahalSecimi>()

  for (const mahal of d.mahaller) {
    const seritler: MahalSeridi[] = []
    const gorulenTur = new Set<string>()
    const kullanilanModel = new Set<string>()
    for (const bolumId of parcalar.get(mahal.id) ?? []) {
      const kume = kumeler.get(bolumId)
      if (kume === undefined) continue
      const ad = dilAdi(kume.bolum.ad_tr, kume.bolum.ad_en, dil)
      if (ad === null) continue

      // Modeli olan seriler, model sayısına göre çoktan aza (kararlı: yayındaki seri sırası korunur).
      const seriler = kume.aileler
        .map((aile) => ({ aile, n: modeller.get(aile.id)?.length ?? 0 }))
        .filter((s) => s.n > 0)
        .sort((a, b) => b.n - a.n)
        .map((s) => s.aile)
      if (seriler.length === 0) continue

      const turler = [...new Set(seriler.map((s) => d.kategoriler.get(s.kategori_id)?.kod ?? '').filter((t) => t !== ''))]
      if (turler.length > 0 && turler.every((t) => gorulenTur.has(t))) continue
      for (const t of turler) gorulenTur.add(t)

      const adaylar: SeriAdayi[] = []
      for (const aile of seriler) {
        const kategori = d.kategoriler.get(aile.kategori_id)
        if (kategori === undefined || seriElenirMi(kategori.kokKod, kategori.kod, aile.kod)) continue
        if (dilAdi(aile.ad_tr, aile.ad_en, dil) === null) continue
        adaylar.push({ aile, kategoriKod: kategori.kod })
      }
      const secilen = seritUrunleri(adaylar, modeller, dil, fotografli, { enAz: MAHAL_SERIT_KART_EN_AZ, kullanilan: kullanilanModel })
      if (secilen === null) continue
      for (const s of secilen) kullanilanModel.add(s.model.id)
      seritler.push({ id: `as-m-${kume.alanKod}-${kume.bolum.kod}`, ad, secilen })
    }
    sonuc.set(mahal.kod, { seritler })
  }
  return sonuc
}
