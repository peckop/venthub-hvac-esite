import { cache } from 'react'
import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Dil } from '@/lib/dil'
import type { FanVeriSeti } from '@/lib/hesaplayici/fan-tipler'
import { kategoriAgaciYukle, markaListesiYukle, seriEgriKademeleriYukle, seriModelleriTopluYukle, seriSesKademeleriYukle, yayindakiSerilerYukle } from '@/lib/services/katalog/yukleyici'
import type { KategoriDugumu } from '@/lib/services/katalog'
import { katalogOnbellegi, onbellegiAtlayarak } from '@/lib/services/katalog/onbellek'
import { YAYINDA, listeOku, secim, tumSatirlariOku } from '@/lib/services/katalog/sorgu'
import type { KatalogAile, KatalogEgriKademesi, KatalogMarka, KatalogModelOzet, KatalogSesKademesi } from '@/lib/services/katalog/tipler'
import { supabaseOkumaIstemcisi } from '@/lib/supabase/okuma'
import { etiket } from '@/lib/tazeleme/etiket'
import { gunluk } from '@/lib/tazeleme/gunluk'
import { VITRIN_KIRACI_ID } from '@/lib/tazeleme/kiraci'
import { modelElenirMi } from './anasayfa'
import { fanVeriBellegiAnahtari, fanVeriBellegindenOku, type OkunmusFanVeri } from './fan-veri-bellegi'
import { HESAPLA_GRUPLARI, adayKur, type KategoriBilgisi } from './hesapla-adaylar'
import {
  BOYUT_SINIRI_BAYT,
  BOYUT_UYARI_BAYT,
  EK_KALEM_EN_COK,
  asamaDokumu,
  asamaOlc,
  boyutDurumu,
  dokumGunlugu,
  dokumKalemleri,
  kalemSinirla,
  parcaGunlugu,
  sogukAsamaBildir,
  sogukAsamalariTopla,
  sogukIstekKaynagi,
  type AsamaOlcer,
  type AsamaSuresi,
} from './hesapla-soguk-olcum'
import { okumaOlcumuKapsaminda } from '@/lib/services/katalog/okuma-olcumu'

/**
 * Hesapla fan veri setinin TOPLU ve ÖNBELLEKLİ okuması (URN-432, HS2-105..113). Yayındaki seriler -> modeller -> eğri ve ses kademeleri: her adım TOPLU
 * yükleyicidir (seri ya da model başına istek yok, N+1 yok); parça boyutları yükleyicilerin kendi sınırlarına uyar. Sonuç dil başına TEK önbellek girdisidir
 * (`fanVeriSetiYukle(dil)`); çağıran (Tasarım `fan-secim.ts`) veriyi parametre olarak alır, tarayıcıya bütün liste GİTMEZ. Fiyat yükleyicisi İÇE ALINMAZ
 * (rendering-cache-standard §1).
 *
 * TAZELEME: girdi `liste(aile)`, `liste(urun)` (model ve kademe olayları da bunu çeker, `esleme.ts`), `liste(kategori)`, `liste(marka)` ve kimliksiz geniş
 * `kademe` etiketini taşır; model başına kademe etiketi TAŞIMAZ (1.238 etiket Next'in girdi başına 128 sınırını aşar), kademe satırı olayı yine `liste(urun)` çeker.
 * HATA: okuma düşerse fırlatır ve girdi YAZILMAZ (`katalogOnbellegi`); boş veri seti hata değildir.
 *
 * BOYUT: sonuç `unstable_cache` girdisidir (JSON); prototipte 1.238 model ve eğrileri ~514 KB'dir (Next veri önbelleği girdi sınırı 2 MB). Gerçek boyut yayında ölçülür: soğuk koşu `hesapla-fan-veri-seti-soguk` satırına `bayt` yazar, 1,5 MB üstü `hesapla-fan-veri-seti-buyuk` uyarısı verir (URN-436).
 */

/** Kademe okumalarının tek çağrıdaki en çok model sayısı: yükleyicilerin etiket sınırı (`SES_KADEME_EN_COK_MODEL`, 100) altında kalır. */
export const KADEME_PARCA_BOYUTU = 100

/** Kademe aşamasında aynı anda uçuşta tutulan en çok istek (URN-436: 24 eşzamanlı istek yayında 2-15 sn sürdü; yayın sonrası günlükle ayarlanır). */
export const KADEME_ESZAMANLILIGI = 6

/**
 * Aynı anda en çok `tavan` işi çalıştıran sınırlayıcı (FIFO). Yuva, bekleyene DEVREDİLİR (sayaç düşmeden): araya giren yeni çağrı tavanı aşamaz.
 * Hata `is`'ten yükselir ve yuvayı serbest bırakır; sıra karışmaz.
 */
export function eszamanlilikSiniri(tavan: number): <T>(is: () => Promise<T>) => Promise<T> {
  let calisan = 0
  const kuyruk: Array<() => void> = []
  return async <T>(is: () => Promise<T>): Promise<T> => {
    if (calisan >= tavan) await new Promise<void>((coz) => kuyruk.push(coz))
    else calisan += 1
    try {
      return await is()
    } finally {
      const siradaki = kuyruk.shift()
      if (siradaki === undefined) calisan -= 1
      else siradaki()
    }
  }
}

export interface HesaplaAdayYukleyicileri {
  yayindakiSeriler(): Promise<readonly KatalogAile[]>
  kategoriler(): Promise<ReadonlyMap<string, KategoriBilgisi>>
  markaListesi(): Promise<readonly KatalogMarka[]>
  seriModelleri(aileIdleri: readonly string[]): Promise<ReadonlyMap<string, { modeller: readonly KatalogModelOzet[] }>>
  /** En çok `KADEME_PARCA_BOYUTU` model kimliği alır. */
  egriKademeleri(modelIdleri: readonly string[]): Promise<readonly KatalogEgriKademesi[]>
  /** En çok `KADEME_PARCA_BOYUTU` model kimliği alır. */
  sesKademeleri(modelIdleri: readonly string[]): Promise<readonly KatalogSesKademesi[]>
  seriKullanimlari(): Promise<ReadonlyMap<string, unknown>>
}

function parcala<T>(liste: readonly T[], boyut: number): T[][] {
  const parcalar: T[][] = []
  for (let bas = 0; bas < liste.length; bas += boyut) parcalar.push(liste.slice(bas, bas + boyut))
  return parcalar
}

/** Seri kimliği -> ham `seri_kaydi.kullanim` (yalnız o JSON yolu; ağır `seri_kaydi` bütünü ve seri başına okuma yok). Sayfalı, hata `KatalogOkumaHatasi`. */
export async function seriKullanimlariOku(supabase: SupabaseClient<Database>): Promise<Map<string, unknown>> {
  const satirlar = await tumSatirlariOku((bas, son) =>
    listeOku('katalog_aile', supabase.from('katalog_aile').select(secim(['id', 'kullanim:seri_kaydi->kullanim'] as const)).eq('durum', YAYINDA).order('id').range(bas, son)),
  )
  return new Map(satirlar.map((s) => [s.id, s.kullanim] as const))
}

/** Kategori ağacı -> kimlik / kod ve ad haritası (ağacın bütün kademeleri). */
export function kategoriHaritasi(dugumler: readonly KategoriDugumu[]): Map<string, KategoriBilgisi> {
  const harita = new Map<string, KategoriBilgisi>()
  const gez = (liste: readonly KategoriDugumu[]): void => {
    for (const d of liste) {
      harita.set(d.id, { kod: d.kod, ad_tr: d.ad_tr, ad_en: d.ad_en })
      gez(d.cocuklar)
    }
  }
  gez(dugumler)
  return harita
}

/**
 * Orkestrasyon (DI): veri setini kurar. Sayfalama ve parçalama yükleyicidedir; burada her adım TEK toplu çağrıdır (kademe: model başına değil, parça başına).
 *
 * KOŞUTLUK (URN-436): dört ilk okuma birlikte başlar, ama model okuması YALNIZ seri listesi ile kategori haritasını bekler (hangi serinin aracın
 * bildiği kategoride olduğunu onlar söyler); marka listesi ve seri kullanımları (sayfalı, önbelleksiz okuma) model ve kademe okumalarıyla yan yana
 * sürer ve ancak `adayKur` öncesinde beklenir. Sonuç, eski sıralı akışla aynı girdilerle aynı `adayKur` çağrısıdır (eşdeğerlik testi).
 * `olc` verilirse (yalnız önbellek kaçırılınca: `fanVeriSetiSogukOku`) her aşamanın süresini bildirir; verilmezse ölçüm maliyeti sıfırdır.
 */
export async function fanVeriSetiOku(y: HesaplaAdayYukleyicileri, dil: Dil, olc?: AsamaOlcer): Promise<FanVeriSeti> {
  const serilerSozu = asamaOlc(olc, 'seriler', () => y.yayindakiSeriler())
  const kategorilerSozu = asamaOlc(olc, 'kategoriler', () => y.kategoriler())
  const markalarSozu = asamaOlc(olc, 'marka-listesi', () => y.markaListesi())
  const kullanimlarSozu = asamaOlc(olc, 'kullanimlar', () => y.seriKullanimlari())
  // Önce seri ya da kategori okuması düşerse bu ikisi hiç beklenmez; ret "işlenmemiş" sayılmasın (asıl bekleme aşağıda, hata orada yükselir).
  markalarSozu.catch(() => undefined)
  kullanimlarSozu.catch(() => undefined)
  const [tumSeriler, kategoriler] = await Promise.all([serilerSozu, kategorilerSozu])
  // Aracın bilmediği kategorinin serisi için model okunmaz.
  const seriler = tumSeriler.filter((s) => HESAPLA_GRUPLARI.has(kategoriler.get(s.kategori_id)?.kod ?? ''))
  const modeller = seriler.length === 0 ? new Map<string, { modeller: readonly KatalogModelOzet[] }>() : await asamaOlc(olc, 'modeller', () => y.seriModelleri(seriler.map((s) => s.id)))
  const modelIdleri = [...new Set(seriler.flatMap((s) => (modeller.get(s.id)?.modeller ?? []).filter((m) => !modelElenirMi(m)).map((m) => m.id)))].sort()
  const parcalar = parcala(modelIdleri, KADEME_PARCA_BOYUTU)
  const kademeOku = async () => {
    // Eşzamanlılık tavanı (URN-436): ~24 isteğin hepsi aynı anda atılınca yayında her biri 2-15 sn sürdü (28 ms'lik sorgular, DB'de ortalama 22 ms);
    // en çok `KADEME_ESZAMANLILIGI` istek uçuşta tutulur. Sıra ve sonuç aynı: önce eğri parçaları, sonra ses parçaları, parça sırasıyla.
    const sinir = eszamanlilikSiniri(KADEME_ESZAMANLILIGI)
    const [egriParcalari, sesParcalari] = await Promise.all([
      Promise.all(parcalar.map((p) => sinir(() => y.egriKademeleri(p)))),
      Promise.all(parcalar.map((p) => sinir(() => y.sesKademeleri(p)))),
    ])
    return { egri: egriParcalari.flat(), ses: sesParcalari.flat() }
  }
  const kademeler = parcalar.length === 0 ? { egri: [], ses: [] } : await asamaOlc(olc, 'kademe', kademeOku)
  const [markalar, kullanimlar] = await Promise.all([markalarSozu, kullanimlarSozu])
  return asamaOlc(olc, 'hesap', async () => adayKur({ seriler, modeller, markalar, kategoriler, egriKademeleri: kademeler.egri, sesKademeleri: kademeler.ses, kullanimlar }, dil))
}

/**
 * Soğuk yol (önbellek kaçırıldı): veri setini kurar, aşama sürelerini ve JSON boyutunu ölçer. Tek satır günlük (`hesapla-fan-veri-seti-soguk`: aşama
 * süreleri, toplam, bayt, model sayısı; veri ve SKU YAZILMAZ) ve eşik aşılırsa ayrı uyarı (`hesapla-fan-veri-seti-buyuk`: 2 MB'ı aşan girdi Next
 * veri önbelleğine YAZILMAZ, her istek soğuk kalır). İstek kapsamı varsa aşamalar route'a taşınır (`Server-Timing`). Hata düşerse fırlatır, günlük yazılmaz.
 */
export async function fanVeriSetiSogukOku(dil: Dil, y: HesaplaAdayYukleyicileri = HESAPLA_ADAY_YUKLEYICILERI): Promise<FanVeriSeti> {
  const asamalar: AsamaSuresi[] = []
  const bas = performance.now()
  // Parça ölçümü (URN-436): aynı soğuk koşuda önbellek parçalarının istek / dönüştürme / önbellek süreleri toplanır.
  const { sonuc: veri, olcum } = await okumaOlcumuKapsaminda(() => fanVeriSetiOku(y, dil, (ad, ms) => void asamalar.push({ ad, ms })))
  const toplamMs = performance.now() - bas
  const bayt = Buffer.byteLength(JSON.stringify(veri))
  const durum = boyutDurumu(bayt)
  const asamaMs = (ad: string): number => asamalar.find((a) => a.ad === ad)?.ms ?? 0
  const modeller = asamaDokumu(asamaMs('modeller'), olcum.parcalar.filter((p) => p.asama === 'modeller'))
  const kademe = asamaDokumu(asamaMs('kademe'), olcum.parcalar.filter((p) => p.asama === 'kademe'))
  gunluk('bilgi', 'hesapla-fan-veri-seti-soguk', {
    dil,
    // Önbellek neden düştü (URN-436): süreç yaşı (yeniden başlama mı) ve soğuk koşuyu başlatan istek (açılış ısıtması mı ziyaretçi mi).
    uptimeSn: Math.floor(process.uptime()),
    kaynak: sogukIstekKaynagi(),
    toplamMs: Math.round(toplamMs),
    asamalar: Object.fromEntries(asamalar.map((a) => [a.ad, Math.round(a.ms)])),
    bayt,
    modelSayisi: veri.model.length,
    modeller: dokumGunlugu(modeller),
    kademe: dokumGunlugu(kademe),
    parcalar: olcum.parcalar.map(parcaGunlugu),
    parcasiz: { istekMs: Math.round(olcum.parcasiz.istekMs), istekSayisi: olcum.parcasiz.istekSayisi, satir: olcum.parcasiz.satir, tahminiBayt: olcum.parcasiz.bayt },
  })
  if (durum !== 'tamam') gunluk('uyari', 'hesapla-fan-veri-seti-buyuk', { dil, bayt, durum, esikBayt: BOYUT_UYARI_BAYT, sinirBayt: BOYUT_SINIRI_BAYT })
  sogukAsamaBildir([...asamalar, { ad: 'toplam', ms: toplamMs }, ...kalemSinirla([...dokumKalemleri('m', modeller), ...dokumKalemleri('k', kademe)], EK_KALEM_EN_COK - 1)])
  return veri
}

/** Gerçek bağlamalar: çerezsiz anon okuma, `React.cache` + etiketli kalıcı önbellek (URN-193). Kademe okumaları dil etiketi için `tr`dir; iki dilin etiketi satırda gelir. */
const KADEME_DILI: Dil = 'tr'
export const HESAPLA_ADAY_YUKLEYICILERI: HesaplaAdayYukleyicileri = {
  yayindakiSeriler: () => yayindakiSerilerYukle(),
  kategoriler: async () => kategoriHaritasi(await kategoriAgaciYukle()),
  markaListesi: () => markaListesiYukle(),
  seriModelleri: (ids) => seriModelleriTopluYukle(ids),
  egriKademeleri: (ids) => seriEgriKademeleriYukle(ids, KADEME_DILI),
  sesKademeleri: (ids) => seriSesKademeleriYukle(ids, KADEME_DILI),
  seriKullanimlari: () => seriKullanimlariOku(supabaseOkumaIstemcisi()),
}

const fanVeriSetiOnbellektenYukle = async (dil: Dil): Promise<OkunmusFanVeri> => {
  // Dış girdinin yazımı (URN-436): okuma bitişinden `unstable_cache` dönüşüne kadar geçen süre (yazım + JSON). Yalnız soğuk koşuda dolar; isabette `okuBitis` hiç atanmaz.
  let okuBitis: number | undefined
  const okunmus = await katalogOnbellegi<OkunmusFanVeri>({
    ad: 'hesapla-fan-veri-seti',
    kiraciId: VITRIN_KIRACI_ID,
    diller: [dil],
    girdiler: [],
    etiketler: (kiraciId, d) => [
      etiket.liste(kiraciId, d, 'aile'),
      etiket.liste(kiraciId, d, 'urun'),
      etiket.liste(kiraciId, d, 'kategori'),
      etiket.liste(kiraciId, d, 'marka'),
      etiket.kademe(kiraciId, d),
    ],
    oku: async () => {
      // Okuma BAŞLARKEN alınan an, değerle birlikte Next girdisine yazılır: bellek katmanı tazeliği bununla ölçer (webhook anından eskiyse bayat).
      const okunduMs = Date.now()
      const veri = await fanVeriSetiSogukOku(dil)
      okuBitis = performance.now()
      return { veri, okunduMs }
    },
  })
  if (okuBitis !== undefined) {
    const yazimMs = performance.now() - okuBitis
    gunluk('bilgi', 'hesapla-fan-veri-seti-yazim', { dil, yazimMs: Math.round(yazimMs) })
    sogukAsamaBildir([{ ad: 'yazim', ms: yazimMs }])
  }
  return okunmus
}

/**
 * Süreç içi son-iyi-değer katmanı (`fan-veri-bellegi.ts`, URN-436): Next önbelleği düşse bile ziyaretçi soğuk okumayı beklemez. Webhook veri setini
 * düşürünce (`fanVeriBelleginiDusur`) `max` profilde eski değer sunulur ve yenileme arkada koşar (kaynağı `yenileme`), `anlik` profilde taze okuma beklenir.
 */
export const fanVeriSetiYukle = cache(
  (dil: Dil): Promise<FanVeriSeti> =>
    fanVeriBellegindenOku(fanVeriBellegiAnahtari(VITRIN_KIRACI_ID, dil), () => fanVeriSetiOnbellektenYukle(dil), {
      yenile: async () => (await sogukAsamalariTopla(() => fanVeriSetiOnbellektenYukle(dil), 'yenileme')).sonuc,
      // `anlik` düşürmeden sonra Next önbelleği eski dönerse son deneme önbelleği atlar, doğrudan veritabanından okur.
      dogrudan: async () => {
        const okunduMs = Date.now()
        return { veri: await onbellegiAtlayarak(() => fanVeriSetiSogukOku(dil)), okunduMs }
      },
      // Isıtma isteği (açılış ve webhook sonrası) bayat değeri beklemeden dönmez: yenilemeyi bekler.
      bekle: sogukIstekKaynagi() === 'isitma',
    }),
)
