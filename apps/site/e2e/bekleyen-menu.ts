import { createRequire } from 'node:module'

/**
 * BEKLEYEN MENÜ SAYFALARI (ALT-326, INV-YENI-SITE-MENU-1'in yoldaşı) — menü bağlantısı olup hedef sayfası henüz yazılmamış adresler.
 *
 * NİÇİN VAR: canlı menü testi (menu.e2e.ts) her menü hedefinin açılmasını ister. Dalga 1'de menüdeki sayfaların çoğu yazılmamıştı;
 * test sürekli kırmızıydı ve KAPI GEVŞEMEZ. Çözüm: yazılmamış sayfa BİR ÜRÜN KARTINA (URN-…) bağlanır. Kart AÇIK ise o adresin
 * 4xx vermesi "bilinen" sayılır (test geçer, ama her koşuda görünür kayıt düşer); kart Done ise ya da adres burada yoksa 4xx KIRMIZIDIR.
 * Böylece kırmızı yalnız gerçek eksiği (kartı kapanmış ama yayında olmayan sayfa, ya da hiç sayılmamış kopuk bağlantı) gösterir.
 *
 * KURALLAR (değişirse eşlik testi bekleyen-menu.test.ts, INV-YENI-SITE-MENU-2, kırmızı olur):
 *  - ANAHTAR TAM ADRESTİR (yol + varsa sorgu), ÖN EK DEĞİL. Eşleşme tam eşitliktir (Map.get); `startsWith`, `includes`, düzenli ifade YASAK.
 *    Emsal kaza: docs/audits/rec-300-taban-2026-10-09.md:127-128 — ön ekli "bilinen" liste 75 gerçek kusuru gizledi. `/tr/markalar`
 *    listedeyse `/tr/markalar/vortice` ya da `/tr/markalar/` listede DEĞİLDİR ve 404'ü kırmızıdır.
 *  - Kaynak tektir: adresler ve kartları YALNIZ bu dosyada. scripts/board/kart-durum.cjs bu bloğu okur (biçim katı: bir satırda bir
 *    `'/yol': 'URN-NNN',` girdisi) ve kart durumunu kart-durum.json'a yazar. Bu dosyaya girdi ekleyen/çıkaran kişi
 *    `node scripts/board/kart-durum.cjs --yaz` koşar ve JSON'u aynı PR'da commit'ler.
 *  - Adres kaynağı: apps/site/lib/rota/tohum/adres.json ve bant-menu.ts (adres menüde çizilen kimliklerden). Tohumda ya da menüde
 *    olmayan adres listeye giremez (eşlik testi).
 *  - Sayfa yayına çıkınca adres BURADAN ÇIKARILIR ve kart-durum.json aynı PR'da yenilenir. Çıkarılmazsa canlı test KIRMIZIDIR
 *    ("listeden çıkar: <adres>": liste sessizce eskimesin). "Bilinen" yalnız 404 ve 410'dur; 5xx, 401, 403, 429 kırmızıdır (E1).
 */

/**
 * Tam adres (yol + sorgu) → kart numarası. Sıra: kart numarasına göre. URN-234 menüde adresi olmadığı için burada YOKTUR.
 * Biçim kart-durum.cjs'in ayrıştırdığı biçimdir; satırı bölme, hesaplanan anahtar kullanma.
 */
export const BEKLEYEN_MENU: Readonly<Record<string, string>> = {
  // Markalar liste sayfası
  '/tr/markalar': 'URN-202',
  '/en/brands': 'URN-202',
  // Bilgi Merkezi
  '/tr/bilgi-merkezi': 'URN-204',
  '/en/knowledge-hub': 'URN-204',
  // Belgeler
  '/tr/belgeler': 'URN-205',
  '/en/documents': 'URN-205',
  // Hesapla
  '/tr/hesapla': 'URN-206',
  '/en/calculate': 'URN-206',
  // Metin sayfaları: hakkımızda ve yasal metinler
  '/tr/hakkimizda': 'URN-208',
  '/en/about': 'URN-208',
  '/tr/yasal/kvkk': 'URN-208',
  '/en/legal/privacy-notice': 'URN-208',
  '/tr/yasal/gizlilik': 'URN-208',
  '/en/legal/privacy-policy': 'URN-208',
  '/tr/yasal/cerez': 'URN-208',
  '/en/legal/cookies': 'URN-208',
  '/tr/yasal/kullanim-kosullari': 'URN-208',
  '/en/legal/terms-of-use': 'URN-208',
  // Uygulama Alanları liste sayfası
  '/tr/uygulama-alanlari': 'URN-233',
  '/en/applications': 'URN-233',
  // Hesap sayfası: yalnız EN adresi açılmıyor (TR /tr/hesap açılıyor)
  '/en/account': 'URN-237',
  // İletişim
  '/tr/iletisim': 'URN-240',
  '/en/contact': 'URN-240',
  // Destek (SSS bu sayfanın #sss bölümüdür; parça adresten atılır)
  '/tr/destek': 'URN-241',
  '/en/support': 'URN-241',
  // Site haritası
  '/tr/site-haritasi': 'URN-242',
  '/en/sitemap': 'URN-242',
}

const BEKLEYEN_HARITA: ReadonlyMap<string, string> = new Map(Object.entries(BEKLEYEN_MENU))

/** Listedeki tekil kart numaraları (sıralı); kart-durum.json'un kart kümesi bununla BİREBİR aynı olmalı. */
export const BEKLEYEN_URNLER: readonly string[] = [...new Set(Object.values(BEKLEYEN_MENU))].sort()

/** kart-durum.json bundan eskiyse (generatedAt) bilinen sayılmaz: 3 gün. Sınırın TAM kendisi (3 gün 0 ms) tazedir. */
export const KART_DURUM_BAYATLIK_MS = 3 * 24 * 60 * 60 * 1000
/** Saat sapması payı: generatedAt gelecekte ise (bu paydan fazla) dosya geçersizdir (bozuk ya da elle yazılmış). */
const GELECEK_PAYI_MS = 5 * 60 * 1000

export const BAYAT_MESAJI = 'kart-durum.json bayat, node scripts/board/kart-durum.cjs --yaz'

/** Bir menü bağlantısının ölçüm sonucu: HTTP durumu ya da ağ hatası (menu.e2e.ts üretir). */
export type MenuSonucu = { adres: string; durum: number } | { adres: string; hata: string }

export interface KartKaydi {
  urn: string
  id: string
  numara: string
  sutun: string
  columnId: string
  durum: string
  acik: boolean
  completedAt: string | null
}

export interface KartDurumDosyasi {
  surum: number
  generatedAt: string
  hash: string
  kartlar: KartKaydi[]
}

/** kart-durum.cjs'in ihraç ettiği, burada kullanılan yüzey: hash ve DB'siz doğrulama TEK yerde yaşar (iki uygulama ayrışmasın). */
interface KartDurumModulu {
  dosyaSorunlari(dosya: unknown, secenek?: { beklenenUrnler?: readonly string[] }): string[]
}
const kartDurum = createRequire(__filename)('../../../scripts/board/kart-durum.cjs') as KartDurumModulu

/**
 * Bağlantı adresini liste anahtarına çevirir: yol + sorgu, köken ve parça atılır (menu.e2e.ts toplayıcısıyla aynı kurala göre:
 * köken zaten aynı kökenle süzülmüştür). Göreli adres de kabul edilir.
 */
export function yolAnahtari(adres: string): string {
  const url = new URL(adres, 'http://liste.test')
  return `${url.pathname}${url.search}`
}

export type KartTablosu = { hazir: true; kartlar: ReadonlyMap<string, KartKaydi> } | { hazir: false; neden: string }

/**
 * kart-durum.json içeriğini (JSON.parse sonucu ya da okunamadıysa null) kullanıma hazırlar: DB'siz tutarlılık (hash, alanlar) ve
 * tazelik. Geçersiz ya da bayat dosya "hazır değil" döner: o durumda hiçbir adres "bilinen" sayılmaz. Listedeki her kartın dosyada
 * bulunması burada DEĞİL, adres başına `menuKararlari`da (kart yoksa o adres kırmızı) ve DB'siz eşlik testinde aranır.
 */
export function kartTablosuHazirla(dosya: unknown, simdi: Date): KartTablosu {
  if (dosya === null || dosya === undefined) return { hazir: false, neden: 'kart-durum.json okunamadı ya da yok' }
  const sorunlar = kartDurum.dosyaSorunlari(dosya)
  if (sorunlar.length > 0) return { hazir: false, neden: `kart-durum.json geçersiz: ${sorunlar.join('; ')}` }
  const d = dosya as KartDurumDosyasi
  const yas = simdi.getTime() - Date.parse(d.generatedAt)
  if (yas < -GELECEK_PAYI_MS) return { hazir: false, neden: `kart-durum.json geçersiz: generatedAt gelecekte (${d.generatedAt})` }
  if (!(yas <= KART_DURUM_BAYATLIK_MS)) {
    const gun = Math.floor(yas / (24 * 60 * 60 * 1000))
    return { hazir: false, neden: `${BAYAT_MESAJI} (generatedAt ${d.generatedAt}, ${gun} gün önce; sınır 3 gün)` }
  }
  return { hazir: true, kartlar: new Map(d.kartlar.map((k) => [k.urn, k])) }
}

export interface MenuKarari {
  /** Test kırmızısı satırları (adresle). Boş değilse test başarısızdır. */
  kirmizi: string[]
  /** Bilinen bekleyen sayfalar: test geçer, kayıt düşer (annotation). */
  bilinen: { adres: string; durum: number; urn: string; aciklama: string }[]
}

/**
 * Bekleyen bir sayfanın "yok" sayılabilecek tek HTTP durumları: 404 (bulunamadı) ve 410 (kalıcı yok). 5xx (arıza), 401/403 (erişim),
 * 429 (hız sınırı) ve diğerleri sayfanın YOKLUĞUNU göstermez; bunları "bilinen" saymak o adresteki gerçek bir kusuru gizlerdi.
 */
const BEKLEYEN_DURUMLARI: ReadonlySet<number> = new Set([404, 410])

export const sonucSatiri = (s: MenuSonucu): string => ('durum' in s ? `${s.durum} ${s.adres}` : `AĞ HATASI ${s.adres} (${s.hata})`)

/**
 * Ölçüm sonuçlarını karara bağlar. SAF (kart dosyası ve zaman dışarıdan).
 *  - ağ hatası                                           → kırmızı (durumu bilinmeyen adres "bekleyen" sayılmaz)
 *  - durum >= 400 ve adres listede YOK                    → kırmızı
 *  - durum < 400, listede                                 → kırmızı "listeden çıkar" (sayfa açılıyor; liste sessizce eskimesin)
 *  - durum >= 400, listede, durum 404/410 DEĞİL           → kırmızı "beklenmeyen durum" (5xx, 401, 403, 429...; kart dosyasına bakılmaz)
 *  - 404/410, listede, kart dosyası geçersiz/bayat/kartı yok → kırmızı
 *  - 404/410, listede, kart Done                          → kırmızı
 *  - 404/410, listede, kart AÇIK                          → bilinen (geçer, kayıt düşer)
 */
export function menuKararlari(sonuclar: readonly MenuSonucu[], kartDosyasi: unknown, simdi: Date): MenuKarari {
  const karar: MenuKarari = { kirmizi: [], bilinen: [] }
  let tablo: KartTablosu | null = null
  for (const s of sonuclar) {
    const yol = yolAnahtari(s.adres)
    const urn = BEKLEYEN_HARITA.get(yol)
    if (!('durum' in s)) {
      karar.kirmizi.push(sonucSatiri(s))
      continue
    }
    if (s.durum < 400) {
      if (urn !== undefined) {
        karar.kirmizi.push(
          `${sonucSatiri(s)} — listeden çıkar: ${yol} (${urn}) artık AÇILIYOR; adresi apps/site/e2e/bekleyen-menu.ts'ten çıkar ve node scripts/board/kart-durum.cjs --yaz ile dosyayı yenile`,
        )
      }
      continue
    }
    if (urn === undefined) {
      karar.kirmizi.push(`${sonucSatiri(s)} — bekleyen listede YOK (apps/site/e2e/bekleyen-menu.ts); sayfayı yaz ya da bir ürün kartına bağla`)
      continue
    }
    if (!BEKLEYEN_DURUMLARI.has(s.durum)) {
      karar.kirmizi.push(
        `${sonucSatiri(s)} — ${urn} bekleyen listede ama beklenmeyen durum ${s.durum}: bekleyen sayfa yalnız 404 ya da 410 verebilir; 5xx, 401, 403, 429 gibi durumlar sayfanın yokluğunu değil bir arızayı ya da erişim sorununu gösterir`,
      )
      continue
    }
    tablo ??= kartTablosuHazirla(kartDosyasi, simdi)
    if (!tablo.hazir) {
      karar.kirmizi.push(`${sonucSatiri(s)} — ${urn} bilinen sayılmadı: ${tablo.neden}`)
      continue
    }
    const kart = tablo.kartlar.get(urn)
    if (!kart) {
      karar.kirmizi.push(`${sonucSatiri(s)} — ${urn} kart-durum.json'da YOK (node scripts/board/kart-durum.cjs --yaz)`)
      continue
    }
    if (!kart.acik) {
      karar.kirmizi.push(`${sonucSatiri(s)} — ${urn} kartı Done (${kart.completedAt ?? 'tarih yok'}) ama sayfa yayında değil: sayfa eksik ya da kart erken kapandı`)
      continue
    }
    karar.bilinen.push({
      adres: s.adres,
      durum: s.durum,
      urn,
      aciklama: `${sonucSatiri(s)} — bilinen bekleyen sayfa: ${urn} açık (${kart.sutun})`,
    })
  }
  return karar
}
