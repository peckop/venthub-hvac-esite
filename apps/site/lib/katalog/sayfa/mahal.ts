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
import { MEKAN_SERI_SIRASI, siraNo } from '@/lib/katalog/prototip-sira'
import { modelElenirMi, seriElenirMi, seritUrunleri, type SeriAdayi, type SecilenUrun } from './anasayfa'
import { dilAdi } from './icerik'

/**
 * Ana sayfa mahal seçimi (URN-212 D3) SAF kurucusu: DB satırlarını alır, "hangi mahalde hangi bölüm, hangi şerit, hangi kartlar" sorusunu
 * yanıtlar; sorgu atmaz, çizmez. Prototip: `Vitrin-ERP/templates/anasayfa/AnaSayfa.dc.html` (satır 113-116, 175-181) ve `_kart/katalog.js`
 * `alan` (satır 560-577). Her kural prototipteki satırına dayanır:
 *  - Bölümün serileri (`KT.alan`, katalog.js:563-575; KATALOG kuralı KTL-162): (a) `kural_etiket` boşsa `kural_tur` kategorilerindeki serilerin hepsi;
 *    (b) doluysa `kural_tur` ile o alanın (`kural_etiket` = alan kodu) etiketinin kesişimi, etiketin kaynağı (açık ya da türetilmiş) ayırt EDİLMEZ
 *    (`kaynak` kolonu anon'a kapalıdır ve gerekmez; yanlış türetilmiş etiketleri KTL-163 arşive çeker); (c) `uygulama_bolum_kalemi`: `haric=false` eklenir,
 *    `haric=true` çıkarılır (prototip `icerik` ve `cikar`); (d) modeli olmayan seri çizilmez. Sıra: model sayısına göre çoktan aza (kararlı sıralama);
 *    eşit sayıda önce `kural_tur` sırası, sonra tür içi sıra (yayındaki sira, kod), en sonda kalemle eklenenler (prototip `[...kural, ...icerik]`).
 *  - Bir mahalde aynı tür bir kez (AnaSayfa.dc.html:179 `turGor`): bölümün türlerinin HEPSİ daha önce görülmüşse bölüm düşer. (Bu yüzden banyo-tuvalet
 *    mekânında `wc`, yaşam-çalışma alanında ticari ısı geri kazanım ve otoparkta duman tahliyesi görünmez.)
 *  - Şerit (AnaSayfa.dc.html:175 `seritSec`, `seritUrunleri`): fotoğraflı seri/model önce, her seriden sırayla bir model, en çok 10 kart; en az 2 kart
 *    (`L.length >= 2`). Aynı model bir mahalin iki şeridinde tekrarlanmaz (`kul`). Bu yüzden aynı bölüm farklı mahalde farklı kart sırası gösterebilir.
 *  - Sıra: `uygulama_mahal_parca.sira`.
 *  - `kul` tohumu (URN-245): banttaki modeller (`anasayfa-bant.ts`) her mahalde de dışlanır (`mahalSecimleri` `bant` argümanı).
 *  - Kapak (prototip `mUrun`): parça sırasıyla bölümlerin serilerinden, serinin ilk fotoğraflı ve elenmemiş modeli; tekil, en çok 3. Tür
 *    tekrarı, `ak` grubu ve bant `mUrun`a uygulanmaz.
 *
 * VERİ AÇIĞI (16 Aralık canlı ölçüm, KATALOG #3072 doldurur): prototipte `icerik` çıplak kategori kodları (`smoke-exhaust-fans`, `merkezi-egzoz`, `axial-industrial-fans`...)
 * ve `cikar` ("duct-fans:vortice-radon-range-circular") paket dönüşümünde (`katalog-m2-paket-kurallar.mjs`) `kural_tur`a ve `haric` kaleme YAZILMADI: kuralı
 * olmayan 8 bölümün (`duman`, `genel-egzoz`, `radyal`, `hucreli`, `tavan`, `havalandirma`, `duman-tahliyesi`, `merkezi-egzoz`) `kural_tur`u boş, `haric` kalem 0.
 * Bu modül veriyi uydurmaz: `kural_etiket` ve `kural_tur` ikisi de boşsa kural yoktur, bölüm (kalemle eklenenler dışında) seri vermez ve çizilmez; köprü ya da
 * tahmin kuralı YOKTUR (boş kutu çizilmez, yanlış seri gösterilmez). Katalog veriyi doldurunca bölüm kendiliğinden dolar, bu dosyada değişiklik gerekmez.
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
  /** Kapak fotoğrafı adayları (prototip `mUrun`, en çok 3). */
  kapakAdaylari: SecilenUrun[]
}

/** Prototip `mUrun` satır 175 ailesi elemesi: "kategori kodu + seri kodu"nda yedek, aksesuar, kasa (`ak` grubu bakılmaz). */
const KAPAK_ELENEN = /yedek|spare|aksesuar|accessor|kasa|housing/i
const KAPAK_ADAYI_EN_COK = 3

const bosMu = (deger: string | null): boolean => deger === null || deger.trim() === ''

export interface BolumSerileri {
  bolum: KatalogUygulamaBolumu
  alanKod: string
  /** Bölümün serileri: kural_tur sırası, tür içi yayındaki sıra, sonra kalemle eklenenler (model sayısına göre sıralama modeller bilinince yapılır). */
  aileler: KatalogAile[]
}

/** Bölümlerin seri kümeleri (modelsiz). Girdileri değiştirmez. Uygulama alanı sayfaları (URN-233) aynı kuralı kullanır: ana sayfa ile sayfa arasında seri kuralı ayrışmaz. */
export function bolumSeriKumeleri(d: MahalDunyasi): Map<string, BolumSerileri> {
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
  const aileKimlikle = new Map(d.aileler.map((a) => [a.id, a] as const))
  const ekleKalemleri = new Map<string, KatalogBolumKalemi[]>()
  const haricKalemi = new Map<string, Set<string>>()
  for (const k of d.kalemler) {
    if (k.haric) {
      const kume = haricKalemi.get(k.bolum_id) ?? new Set<string>()
      kume.add(k.aile_id)
      haricKalemi.set(k.bolum_id, kume)
    } else {
      ekleKalemleri.set(k.bolum_id, [...(ekleKalemleri.get(k.bolum_id) ?? []), k])
    }
  }

  const sonuc = new Map<string, BolumSerileri>()
  for (const b of d.bolumler) {
    const alanKod = alanKodu.get(b.alan_id)
    if (alanKod === undefined) continue
    const turler = new Set(b.kural_tur)
    // Tür sırası: kural_tur dizisindeki ilk konum (prototip `K.tur.forEach`: kural kümesi tür sırasıyla kurulur).
    const turSirasi = new Map<string, number>()
    b.kural_tur.forEach((tur, i) => {
      if (!turSirasi.has(tur)) turSirasi.set(tur, i)
    })
    const etiketli = bosMu(b.kural_etiket) ? null : (b.kural_etiket ?? '').trim()
    // KTL-162: (a) etiket boşsa kural_tur'daki serilerin hepsi; (b) etiket doluysa kural_tur ∩ o alanın etiketi (kaynak ayrımı yok); (c) kalem ekler ve çıkarır.
    // İkisi de boşsa kural yoktur: kalemle eklenenler dışında seri gelmez (köprü kuralı YOK, tahmin yok).
    const kural = d.aileler.filter((aile) => turler.has(kategoriKodu(aile)) && (etiketli === null || (etiketler.get(aile.id)?.has(etiketli) ?? false)))
    // URN-410 (prototip `KT.alan`, katalog.js:563-575): `hepsi = [...kural, ...icerik]` dizisi çoktan aza KARARLI sıralanır; eşit model sayısında bu dizinin sırası kalır.
    // Prototipte hiçbir yerde `sira` yoktur: kural kümesi `kural.tur` sırasıyla, tür içinde `dal.<tür>.aile` (= MEKAN_SERI_SIRASI) sırasıyla kurulur; `icerik` kuralın
    // DIŞINDA kalanları (tür içi, aynı dizilişle) sonda ekler. DB `katalog_aile.sira` eşitliği BOZMAZ (banyo: Quadro 11 ↔ Ghost 11, DB sırası ters çıkıyordu); yalnız
    // MEKAN sırasında olmayan seriler arasında en sonda kalır. Kalemi (`icerik`) olan seri, DB'de kural etiketi türetmeyle genişlemiş olsa da, prototipteki gibi
    // kuralın değil `icerik` kümesinin parçasıdır: kural kümesi yalnız kalemi OLMAYANlardır (Flexo 6 → Four 6 → Vario I 6).
    const kalemler = ekleKalemleri.get(b.id) ?? []
    const kalemdeki = new Set(kalemler.map((k) => k.aile_id))
    const mekanYeri = (aile: KatalogAile): number => siraNo(MEKAN_SERI_SIRASI, aile.kod)
    const sirali = kural
      .filter((a) => !kalemdeki.has(a.id))
      .sort((p, q) => (turSirasi.get(kategoriKodu(p)) ?? 0) - (turSirasi.get(kategoriKodu(q)) ?? 0) || mekanYeri(p) - mekanYeri(q) || p.sira - q.sira)
    const gorulen = new Set(sirali.map((a) => a.id))
    // `icerik` kümesi (kalem sırasıyla, eşitse MEKAN sırası, sonra `sira`): kuralın ardından (prototip `[...kural, ...icerik]`).
    const icerikSirasi = (k: KatalogBolumKalemi): number => siraNo(MEKAN_SERI_SIRASI, aileKimlikle.get(k.aile_id)?.kod ?? '')
    for (const kalem of [...kalemler].sort((p, q) => p.sira - q.sira || icerikSirasi(p) - icerikSirasi(q) || (aileKimlikle.get(p.aile_id)?.sira ?? 0) - (aileKimlikle.get(q.aile_id)?.sira ?? 0))) {
      const aile = aileKimlikle.get(kalem.aile_id)
      if (aile === undefined || gorulen.has(aile.id)) continue
      // Kalemle gelen seri de kural kümesine uymuyorsa (ör. farklı tür) prototipte olduğu gibi yine eklenir; kural kümesine uyanlar zaten yukarıda ayrıldı.
      gorulen.add(aile.id)
      sirali.push(aile)
    }
    const haric = haricKalemi.get(b.id)
    sonuc.set(b.id, { bolum: b, alanKod, aileler: sirali.filter((a) => !(haric?.has(a.id) ?? false)) })
  }
  return sonuc
}

/** Parçaları mahala göre gruplar; sıra `sira`, eşitse parça kimliği (kararlı). */
export function parcalarMahalaGore(d: MahalDunyasi): Map<string, string[]> {
  const sirali = [...d.parcalar].sort((a, b) => a.sira - b.sira || a.id.localeCompare(b.id))
  const sonuc = new Map<string, string[]>()
  for (const p of sirali) sonuc.set(p.mahal_id, [...(sonuc.get(p.mahal_id) ?? []), p.bolum_id])
  return sonuc
}

/**
 * Prototip `blokS`: `ana_sayfa` işaretli uygulama bölümlerinin serileri (eski "Uygulama alanlarından" bloğu). Blok sayfada çizilmez
 * (prototipte Amazon düzeninde gizli), yalnız banttan seri düşürür.
 */
export function anaSayfaBlokAileleri(d: MahalDunyasi): Set<string> {
  const kumeler = bolumSeriKumeleri(d)
  return new Set(d.bolumler.filter((b) => b.ana_sayfa).flatMap((b) => kumeler.get(b.id)?.aileler.map((a) => a.id) ?? []))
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
 * seri 0 model sayılır ve çizilmez). `fotografli`: model fotoğrafı olan model kimlikleri. `bant`: hiçbir şeride girmeyen modeller.
 */
export function mahalSecimleri(
  d: MahalDunyasi,
  dil: Dil,
  modeller: ReadonlyMap<string, readonly KatalogModelOzet[]>,
  fotografli: ReadonlySet<string>,
  bant: ReadonlySet<string> = new Set(),
): Map<string, MahalSecimi> {
  const kumeler = bolumSeriKumeleri(d)
  const parcalar = parcalarMahalaGore(d)
  const sonuc = new Map<string, MahalSecimi>()

  for (const mahal of d.mahaller) {
    const seritler: MahalSeridi[] = []
    const gorulenTur = new Set<string>()
    const kullanilanModel = new Set<string>(bant)
    const kapakAdaylari: SecilenUrun[] = []
    for (const bolumId of parcalar.get(mahal.id) ?? []) {
      const kume = kumeler.get(bolumId)
      if (kume === undefined) continue
      // Bölüm adı o dilde yoksa bölüm prototipteki gibi YİNE de türünü ve modellerini tüketir (`ad: null` ile kalır, AnaSayfa.dc.html:179-181); yalnız şerit
      // çizilmez: boş başlıklı şerit olmaz. Böylece hangi türün hangi şeritte, hangi modelin hangi kartta çıktığı TR ve EN'de aynıdır (dil değişince dağılım oynamaz).
      const ad = dilAdi(kume.bolum.ad_tr, kume.bolum.ad_en, dil)

      // Modeli olan seriler, model sayısına göre çoktan aza (kararlı: yayındaki seri sırası korunur).
      const seriler = kume.aileler
        .map((aile) => ({ aile, n: modeller.get(aile.id)?.length ?? 0 }))
        .filter((s) => s.n > 0)
        .sort((a, b) => b.n - a.n)
        .map((s) => s.aile)
      if (seriler.length === 0) continue

      for (const aile of seriler) {
        if (kapakAdaylari.length >= KAPAK_ADAYI_EN_COK) break
        if (KAPAK_ELENEN.test(`${d.kategoriler.get(aile.kategori_id)?.kod ?? ''} ${aile.kod}`)) continue
        const model = modeller.get(aile.id)?.find((x) => fotografli.has(x.id) && !modelElenirMi(x))
        if (model !== undefined && !kapakAdaylari.some((s) => s.model.id === model.id)) kapakAdaylari.push({ aile, model })
      }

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
      // Seri sırası adaylarda kuruludur (mekân sırası); Genel sırası burada uygulanmaz.
      const secilen = seritUrunleri(adaylar, modeller, dil, fotografli, { enAz: MAHAL_SERIT_KART_EN_AZ, kullanilan: kullanilanModel, seriSirasi: new Map() })
      if (secilen === null) continue
      for (const s of secilen) kullanilanModel.add(s.model.id)
      if (ad !== null) seritler.push({ id: `as-m-${kume.alanKod}-${kume.bolum.kod}`, ad, secilen })
    }
    sonuc.set(mahal.kod, { seritler, kapakAdaylari })
  }
  return sonuc
}
