import type { Dil } from '@/lib/dil'
import teknikAlanlari from './teknik-alanlar.json'
import type { TeknikGrup, TeknikSatir } from './model-sayfasi'
import { SICAKLIK_ARALIGI_ANAHTARI } from './ikinci-paket'

/**
 * Teknik özellikler tablosunun prototip gruplaması (OPS 22 Aralık, MD "teknik tablo": Performans, Elektrik, Boyut ve ağırlık, Çalışma koşulu).
 * Kaynak: prototip `assets/veri/teknik-alanlar-2026-11-03.json` (kopyası `teknik-alanlar.json`) + `Urun.dc.html` `turAlanlari`: grup sırası sözlükteki
 * `gruplar` sırasıdır; bir grubun alanları kategori türünün (`tur[<kategori kodu>]`) alan listesi sırasıyla gelir; alanın değeri `db` anahtarlarından
 * İLK dolu olandır. Sözlükte yeri olmayan anahtar bu tabloya girmez (uydurma grup yok); hangileri düştüğü `eslesmeyenAnahtarlar` ile ölçülür.
 * Tür sözlükte yoksa `null` döner: çağıran eski (veritabanı sözlüğü) gruplamasına düşer, veri kaybolmaz.
 */

interface AlanSozlugu {
  tr: string
  en: string
  grup: string
  db: readonly string[]
  dbEs: readonly string[]
}

const GRUPLAR: Readonly<Record<string, readonly string[]>> = teknikAlanlari.gruplar
const ALANLAR: Readonly<Record<string, AlanSozlugu>> = teknikAlanlari.alanlar
const TURLER: Readonly<Record<string, readonly string[]>> = teknikAlanlari.tur
/** Sözlükteki bütün alanlar, sözlük sırasıyla (kıyas tablosu: prototip Karsilastir.dc.html:78-81 türe bakmadan hepsini gezer). */
const TUM_ALAN_KODLARI: readonly string[] = Object.keys(teknikAlanlari.alanlar)

/**
 * Prototip sözlüğünde olmayan ama canlıda aynı büyüklüğü taşıyan anahtar (URUN eki, OPS'a bildirildi): `max_pressure_pa` ("Basınç (en çok)", 534 modelde)
 * prototipin `basinc` alanının `db` listesinde yoktur; eklenmezse bu modellerin basıncı Teknik tablodan düşerdi. Prototip listesinden SONRA denenir.
 */
export const EK_ANAHTAR: Readonly<Record<string, readonly string[]>> = {
  basinc: ['max_pressure_pa'],
  // Hava hızı: en yüksek değer yoksa en düşük (URN-339); ikisi birden doluysa "en düşük–en yüksek" aralığı ikinci-paket.ts'te kurulur.
  havaHizi: ['airflow_speed_min_ms'],
}

/** Besleme (OPS 22 Aralık): prototipte satırı var, canlıda tek anahtarı yok; gerilim ve (varsa) frekans birlikte, "230 V · 50 Hz". */
const BESLEME_ANAHTARLARI = ['voltage_v', 'frequency_hz'] as const

function beslemeDegeri(degerler: ReadonlyMap<string, string>): string | undefined {
  const parcalar = BESLEME_ANAHTARLARI.flatMap((k) => {
    const v = degerler.get(k)
    return v === undefined || v === '' ? [] : [v]
  })
  return parcalar.length === 0 ? undefined : parcalar.join(' · ')
}

/** Kategori zincirinde (kökten yaprağa) türü sözlükte olan en derin kategori kodu; yoksa `null`. */
export function teknikTuru(kategoriKodlari: readonly string[]): string | null {
  for (let i = kategoriKodlari.length - 1; i >= 0; i--) {
    const kod = kategoriKodlari[i]
    if (kod !== undefined && Object.prototype.hasOwnProperty.call(TURLER, kod)) return kod
  }
  return null
}

function sicaklikDegeri(degerler: ReadonlyMap<string, string>, id: string): string | undefined {
  const alan = ALANLAR[id]
  if (alan === undefined) return undefined
  const v = degerler.get([...alan.db, ...(EK_ANAHTAR[id] ?? [])].find((k) => degerler.has(k)) ?? '')
  return v === undefined || v === '' ? undefined : v
}

/**
 * @param degerler `teknikDegerleri` çıktısı (anahtar → biçimli değer).
 * @param tur `teknikTuru` sonucu.
 */
export function teknikGruplariProtokol(degerler: ReadonlyMap<string, string>, tur: string, dil: Dil, tumAlanlar = false): TeknikGrup[] {
  const liste = tumAlanlar ? TUM_ALAN_KODLARI : (TURLER[tur] ?? [])
  const gruplar: TeknikGrup[] = []
  for (const [kod, adlar] of Object.entries(GRUPLAR)) {
    const satirlar: TeknikSatir[] = []
    for (const id of liste) {
      const alan = ALANLAR[id]
      if (alan === undefined || alan.grup !== kod) continue
      // `olcu` alanı ayrı "Ölçüler" bölümünde çizilir (prototip: ölçü satırı varken tablodan düşer).
      if (id === 'olcu') continue
      // URN-405 (OPS kararı: prototip kazanır, URN-398'in Besleme gizlemesi geri alındı; prototip Karsilastir.dc.html:82-85): kıyasta ELEKTRİK'te "Besleme" satırı çizilir;
      // "Gerilim aralığı" yalnız hiçbir modelde besleme yoksa çizilir. Prototip veride Besleme ile Gerilim aynı modelde birlikte bulunmaz (kesişim 0): sitede Besleme gerilim
      // + frekanstan türetildiği için besleme değeri olan modelde Gerilim satırı yazılmaz (aynı gerilim ikinci kez çıkmaz). Model sayfası (tumAlanlar=false) etkilenmez.
      if (id === 'gerilim' && tumAlanlar && beslemeDegeri(degerler) !== undefined) continue
      // Çalışma sıcaklığı aralığı (URN-350): en düşük + en yüksek ikisi de doluysa tek satır; en düşük satırı düşer, en yüksek satırı "Çalışma sıcaklığı" etiketiyle aralığı yazar.
      const aralik = degerler.get(SICAKLIK_ARALIGI_ANAHTARI)
      if (aralik !== undefined && id === 'enDusukCalisma') continue
      const aralikSatiri = aralik !== undefined && id === 'enyuksek_calisma_sicakligi'
      let v = aralikSatiri ? aralik : id === 'besleme' ? beslemeDegeri(degerler) : degerler.get([...alan.db, ...(EK_ANAHTAR[id] ?? [])].find((k) => degerler.has(k)) ?? '')
      // URN-365: ortam ve en yüksek çalışma sıcaklığı aynı etikette tek satır; farklıysa nitelik parantezle sonda (prototip kuralı 4), eşitse tek değer.
      if (aralik === undefined && (id === 'sicaklik' || id === 'enyuksek_calisma_sicakligi') && liste.includes('sicaklik') && liste.includes('enyuksek_calisma_sicakligi')) {
        const ortam = sicaklikDegeri(degerler, 'sicaklik')
        const enYuksek = sicaklikDegeri(degerler, 'enyuksek_calisma_sicakligi')
        if (ortam !== undefined && enYuksek !== undefined) {
          if (id === 'enyuksek_calisma_sicakligi') continue
          if (ortam !== enYuksek) v = `${ortam} (${dil === 'tr' ? 'en yüksek' : 'max'} ${enYuksek})`
        }
      }
      // URN-447 (bağımsız okuma): kıyasta yalnız biri kayıtlıysa ("en yüksek çalışma" ya da "ortam") iki ayrı büyüklük tek satırda niteliksiz yan yana durmaz;
      // değer hangi büyüklük olduğunu söyler, nitelik metni ikisi de doluyken kullanılanla aynıdır.
      if (aralik === undefined && tumAlanlar && (id === 'sicaklik' || id === 'enyuksek_calisma_sicakligi')) {
        const ortam = sicaklikDegeri(degerler, 'sicaklik')
        const enYuksek = sicaklikDegeri(degerler, 'enyuksek_calisma_sicakligi')
        if (ortam !== undefined && enYuksek === undefined && id === 'sicaklik') v = `${ortam} (${dil === 'tr' ? 'ortam' : 'ambient'})`
        if (ortam === undefined && enYuksek !== undefined && id === 'enyuksek_calisma_sicakligi') v = `${enYuksek} (${dil === 'tr' ? 'en yüksek' : 'max'})`
      }
      if (v === undefined || v === '') continue
      // URN-447: kıyasta iki sıcaklık alanı tek satırdır ("Çalışma sıcaklığı"); biri ortam, öteki en yüksek çalışma değeri kayıtlı modeller iki ayrı satıra bölünüp boş hücre bırakmaz.
      const ad = aralikSatiri || (tumAlanlar && id === 'enyuksek_calisma_sicakligi') ? (ALANLAR.sicaklik ?? alan) : alan
      satirlar.push({ ad: dil === 'tr' ? ad.tr : ad.en, v })
    }
    if (satirlar.length > 0) gruplar.push({ kod, ad: (dil === 'tr' ? adlar[0] : adlar[1]) ?? kod, satirlar })
  }
  return gruplar
}

/** Sözlük alanının dildeki adı (`teknik-alanlar.json`); alan yoksa `null`. Karşılaştır tablosu "Diğer özellikler" grubunda iki alanı prototipteki yerinde yazar. */
export function alanAdi(id: string, dil: Dil): string | null {
  const alan = ALANLAR[id]
  return alan === undefined ? null : dil === 'tr' ? alan.tr : alan.en
}

/** Teknik grubun dildeki adı ("Boyut ve ağırlık"); o grupta tablo satırı olmasa da bölüm başlığı yazılabilsin (URN-447). */
export function grupAdi(kod: string, dil: Dil): string {
  const adlar = GRUPLAR[kod]
  return (dil === 'tr' ? adlar?.[0] : adlar?.[1]) ?? kod
}

/** Bu türün sözlüğünde yeri olmayan (tabloya girmeyecek) anahtarlar; ölçü anahtarları (`size_*_mm`) ayrı Ölçüler bölümündedir. */
export function eslesmeyenAnahtarlar(anahtarlar: Iterable<string>, tur: string, tumAlanlar = false): string[] {
  const kullanilan = new Set<string>()
  for (const id of tumAlanlar ? TUM_ALAN_KODLARI : (TURLER[tur] ?? [])) {
    const alan = ALANLAR[id]
    if (alan === undefined) continue
    for (const k of alan.db) kullanilan.add(k)
    for (const k of alan.dbEs) kullanilan.add(k)
    for (const k of EK_ANAHTAR[id] ?? []) kullanilan.add(k)
    if (id === 'besleme') for (const k of BESLEME_ANAHTARLARI) kullanilan.add(k)
    if (id === 'enyuksek_calisma_sicakligi') kullanilan.add(SICAKLIK_ARALIGI_ANAHTARI)
  }
  return [...anahtarlar].filter((k) => !kullanilan.has(k))
}
