import type { Dil } from '@/lib/dil'
import type { EgriNokta } from '@/components/ds/data/fanEgrisi'
import type { FanAday, FanEgriKaydi, FanKademeEgrisi, FanTipi, FanVeriSeti } from '@/lib/hesaplayici/fan-tipler'
import type { KatalogAile, KatalogEgriKademesi, KatalogMarka, KatalogModelOzet, KatalogSesKademesi } from '@/lib/services/katalog/tipler'
import { modelElenirMi, urunKarti } from './anasayfa'
import { dilAdi } from './icerik'
import { egriNoktalari } from './model-sayfasi'
import { SES_ALANI_MESAFESI_M, SES_ANAHTARLARI } from './ses-alani'
import { teknikSayi } from './tur-sayfasi'

/**
 * Hesapla fan seçiminin veri seti (URN-432, şartname HS2-105..113): yükleyicilerden gelen HAM veriden Tasarım'ın sözleşmesine (`FanVeriSeti`,
 * `lib/hesaplayici/fan-tipler.ts`) göre kurar. SAF: okuma, önbellek ve ağ yoktur (okuma `hesapla-adaylar-yukle.ts`); girdi değiştirilmez.
 * Fiyat okunmaz (rendering-cache-standard §1). Seçim kuralı (süzgeç, sıra, uygunluk) BURADA DEĞİLDİR: `fan-secim.ts` veriyi parametre alır.
 *
 * BOŞ DEĞER: kaydı olmayan alan `null` kalır, tamamlanmaz. Ağız çapı ya da eğrisi olmayan model listede KALIR (`c`/`e` null; elemeyi seçim yapar).
 * Kullanım kaydı olmayan seri `kullanim` içinde HİÇ yazılmaz (anahtar yok = kayıt yok); süzgecin bunu nasıl ele aldığı seçim tarafındadır.
 */

/**
 * Hesapla'nın bildiği ürün grupları (kategori kodu): prototipteki 1.238 modelin 16 grubu (`veri-uret.py` AILE = fanlar + ısı geri kazanım). Seri bu gruplardan
 * birindeyse aday olur; öteki kategoriler (hız anahtarı, hava perdesi, ısıtıcı...) bu aracın konusu değildir.
 */
export const HESAPLA_GRUPLARI: ReadonlySet<string> = new Set([
  'bathroom-toilet-fans',
  'duct-fans',
  'ducted-central-hrv',
  'cabinet-fans',
  'plug-fans',
  'centrifugal-fans',
  'acid-resistant-fans',
  'single-room-hrv',
  'chimney-fans',
  'smoke-exhaust-fans',
  'roof-fans',
  'axial-industrial-fans',
  'industrial-ceiling-fans',
  'atex-fans',
  'merkezi-egzoz',
  'mekanik-aksesuar',
])

/**
 * Ağız çapı: `diameter_mm` YALNIZ ağzın kanala bağlandığı gruplarda ağızdır (HS2-108); öteki gruplarda (aksiyel, radyal, çatı, duman egzoz, hücreli)
 * pervane/gövde çapıdır ve ağız SAYILMAZ (prototip `veri-uret.py` `agiz`).
 */
const AGIZ_GRUPLARI: ReadonlySet<string> = new Set(['duct-fans', 'bathroom-toilet-fans', 'ducted-central-hrv'])

/**
 * Montaj tipi tablosu: TEK YER (HS2-109). Önce seri kodu (ürün grubunun söylemediği serilerde seri kaydındaki "Kullanım yeri" cümlesi), sonra ürün grubu.
 * Neden `grup-bulucu-veri.ts` `TUR_KOSULLARI` değil: oradaki `montaj` listesi bulucunun ortam/montaj süzgecidir ve çok değerlidir (`centrifugal-fans: ['kanal']`);
 * ondan türetmek radyal fanı tip sırasında öne alırdı, oysa duvardan çıkışta HS2-73 radyal ve çatı gruplarını öne geçirmez (kanalla çıkışta radyal kanal tipiyle birlikte öne geçer, URN-443). Tutarlılık testi: üç grubun değeri `TUR_KOSULLARI` ile çelişmez.
 * Tabloda olmayan seri (ör. Vorticel MHP, MPC-E) `null` kalır: tip sırasında öne alınmaz.
 */
export const MONTAJ_SERI: Readonly<Record<string, FanTipi>> = {
  'vortice-ca-md-e-rf': 'cati', // "kanalın ucuna, çatıdan atış için kurulan ... çatı fanı" (grubu Kanal Tipi)
  'vortice-ca-md-e-w': 'duvar', // "kanalın ucuna kurulan ... duvar fanı" (grubu Kanal Tipi)
  'vortice-heatmaster-f400': 'cati',
  'vortice-torrette-tr-ed': 'cati',
  'vortice-torrette-tr-ed-v': 'cati',
  'vortice-vorticel-a-e': 'duvar',
  'vortice-vorticel-a-e-es': 'duvar',
  'vortice-vorticel-e': 'duvar',
  'vortice-vorticel-ehp': 'duvar',
  'vortice-vorticel-ehp-es': 'duvar',
  'vortice-vorticel-elp': 'duvar',
  'vortice-vorticel-mp': 'duvar',
}
export const MONTAJ_GRUP: Readonly<Record<string, FanTipi>> = {
  'duct-fans': 'kanal',
  'bathroom-toilet-fans': 'duvar',
  'roof-fans': 'cati',
}

export function montajTipi(seriKodu: string, grup: string): FanTipi | null {
  return MONTAJ_SERI[seriKodu] ?? MONTAJ_GRUP[grup] ?? null
}

/** Kategori kimliği -> kod ve iki dilli ad (`dal` sözlüğü için). */
export interface KategoriBilgisi {
  kod: string
  ad_tr: string | null
  ad_en: string | null
}

/**
 * Serinin ham `seri_kaydi.kullanim` değeri -> mekân -> [uygun, kaynak]. Biçim: `[{ mekan, uygun, kaynak, bina, kosul }, ...]`. Aynı mekân iki kez geçerse
 * ilk kayıt kazanır (prototip `veri-uret.py`). Kaynak yazılmamışsa `''` (sözleşme dizgi ister; uydurma kaynak yok). Dizi değilse, boşsa ya da geçerli
 * kayıt yoksa `null` (seri `kullanim`a girmez).
 */
export function kullanimCoz(ham: unknown): Record<string, readonly [string, string]> | null {
  if (!Array.isArray(ham)) return null
  const sonuc: Record<string, readonly [string, string]> = {}
  for (const girdi of ham as unknown[]) {
    if (typeof girdi !== 'object' || girdi === null) continue
    const mekan: unknown = Reflect.get(girdi, 'mekan')
    const uygun: unknown = Reflect.get(girdi, 'uygun')
    const kaynak: unknown = Reflect.get(girdi, 'kaynak')
    if (typeof mekan !== 'string' || mekan === '' || typeof uygun !== 'string' || uygun === '') continue
    if (sonuc[mekan] !== undefined) continue
    sonuc[mekan] = [uygun, typeof kaynak === 'string' ? kaynak.trim() : '']
  }
  return Object.keys(sonuc).length === 0 ? null : sonuc
}

export interface AdayKurGirdisi {
  /** Yayındaki seriler (okuma sırası korunur). */
  seriler: readonly KatalogAile[]
  /** Seri kimliği -> modelleri (okuma sırası korunur). */
  modeller: ReadonlyMap<string, { modeller: readonly KatalogModelOzet[] }>
  markalar: readonly KatalogMarka[]
  kategoriler: ReadonlyMap<string, KategoriBilgisi>
  /** Eğrisi dolu kademe satırları (`egri_pq` dolu), herhangi sırada. */
  egriKademeleri: readonly KatalogEgriKademesi[]
  /** Lp'si dolu kademe satırları, herhangi sırada. */
  sesKademeleri: readonly KatalogSesKademesi[]
  /** Seri kimliği -> ham `seri_kaydi.kullanim`. */
  kullanimlar: ReadonlyMap<string, unknown>
}

const bosDegil = (s: string | null | undefined): string | null => (s === null || s === undefined || s.trim() === '' ? null : s)

function grupla<T extends { model_id: string }>(satirlar: readonly T[]): Map<string, T[]> {
  const harita = new Map<string, T[]>()
  for (const s of satirlar) {
    const liste = harita.get(s.model_id)
    if (liste === undefined) harita.set(s.model_id, [s])
    else liste.push(s)
  }
  return harita
}

/**
 * Lp (3 m, kademe sırasıyla): HER eğri kademesinin 3 m'de ölçülmüş Lp'si varsa dizi, aksi hâlde `null` (HS2-112: eksik ya da mesafesi bilinmeyen değer yazılmaz,
 * dizi kademeyle eşleşmezse hiç yazılmaz). Tek kademeli modelde kademe satırında Lp yoksa teknik kayıttaki `noise_lpa_3m_db` (adı mesafeyi 3 m söyler) yedektir.
 */
function sesDizisi(kademeler: readonly KatalogEgriKademesi[], ses: ReadonlyMap<string, KatalogSesKademesi>, teknik: KatalogModelOzet['teknik']): number[] | null {
  if (kademeler.length === 0) return null
  const dizi: number[] = []
  for (const k of kademeler) {
    const s = ses.get(`${k.model_id}:${k.kademe_no}`)
    const lp = s?.ses_lp_dba
    if (typeof lp === 'number' && Number.isFinite(lp) && s?.ses_lp_mesafe_m === SES_ALANI_MESAFESI_M) dizi.push(lp)
  }
  if (dizi.length === kademeler.length) return dizi
  if (kademeler.length === 1 && dizi.length === 0) {
    const t = teknikSayi(teknik, [SES_ANAHTARLARI[0]])
    if (t !== null) return [t]
  }
  return null
}

export function adayKur(g: AdayKurGirdisi, dil: Dil): FanVeriSeti {
  const markaAdi = new Map(g.markalar.map((m) => [m.id, m.ad.trim()] as const))
  const egriModelBazinda = grupla(g.egriKademeleri)
  const sesAnahtarli = new Map(g.sesKademeleri.map((s) => [`${s.model_id}:${s.kademe_no}`, s] as const))
  const model: FanAday[] = []
  const egri: FanEgriKaydi[] = []
  const egriKimligi = new Map<string, number>()
  const kullanim: Record<string, Readonly<Record<string, readonly [string, string]>>> = {}
  const dal: Record<string, string> = {}

  for (const aile of g.seriler) {
    const kategori = g.kategoriler.get(aile.kategori_id)
    if (kategori === undefined || !HESAPLA_GRUPLARI.has(kategori.kod)) continue
    const grup = kategori.kod
    const marka = aile.marka_id === null ? undefined : markaAdi.get(aile.marka_id)
    const modeller = (g.modeller.get(aile.id)?.modeller ?? []).filter((m) => !modelElenirMi(m))
    if (modeller.length === 0) continue
    const seriKullanimi = kullanimCoz(g.kullanimlar.get(aile.id))
    if (seriKullanimi !== null) kullanim[aile.kod] = seriKullanimi
    const grupAdi = bosDegil(dilAdi(kategori.ad_tr, kategori.ad_en, dil))
    if (grupAdi !== null) dal[grup] = grupAdi

    for (const m of modeller) {
      // Fotoğraf ve adres sözleşmede YOK (seçilen SKU'lar için `hesaplaUrunleri` var): ad için galeri okunmaz.
      const temel = { dil, gorseller: [] }
      // Ad ana sayfa kartıyla AYNI kurucudan (`urunKarti`): marka ön eki ve harf düzeni tek yerde yaşar. O dilde ad yoksa SKU (HS-106).
      const kart = urunKarti({ aile, model: m }, marka === undefined || marka === '' ? temel : { ...temel, markaAdi: marka })

      // Eğri: okunabilir (en az iki noktalı) kademeler, `kademe_no` sırasıyla; kademe adları, Lp ve eğri AYNI kademe listesinden.
      const kademeSatirlari = [...(egriModelBazinda.get(m.id) ?? [])].sort((a, b) => a.kademe_no - b.kademe_no)
      const okunan: Array<{ satir: KatalogEgriKademesi; pq: EgriNokta[] }> = []
      for (const satir of kademeSatirlari) {
        const pq = egriNoktalari(satir.egri_pq)
        if (pq !== null) okunan.push({ satir, pq })
      }
      let e: number | null = null
      if (okunan.length > 0) {
        // Güç eğrisi (`pw`) okunmaz: toplu eğri okumasında `egri_pw` kolonu yok; kayıtsız sayılır (null), uydurulmaz.
        const kayit: FanEgriKaydi = okunan.map(({ pq }): FanKademeEgrisi => [pq, null])
        const anahtar = JSON.stringify(kayit)
        const var_ = egriKimligi.get(anahtar)
        if (var_ === undefined) {
          e = egri.length
          egri.push(kayit)
          egriKimligi.set(anahtar, e)
        } else e = var_
      }
      const kademeSatirlariOkunan = okunan.map((o) => o.satir)
      model.push({
        s: m.sku,
        a: kart.urun.adlar[dil] ?? m.sku,
        f: aile.kod,
        d: grup,
        c: AGIZ_GRUPLARI.has(grup) ? teknikSayi(m.teknik, ['diameter_mm']) : null,
        y: montajTipi(aile.kod, grup),
        e,
        k: okunan.length === 0 ? null : kademeSatirlariOkunan.map((s) => bosDegil(dil === 'tr' ? s.etiket_tr : s.etiket_en)),
        lp: sesDizisi(kademeSatirlariOkunan, sesAnahtarli, m.teknik),
      })
    }
  }
  return { model, egri, kullanim, dal }
}
