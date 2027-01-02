import { DILLER, MOBIL_VARYANT_EKI } from './dil'
import { ACIK_ARACLAR } from './hesaplayici/araclar'
import { icYazimKarari } from './rota/ic-yazim'
import { BOLUMLER, type BolumKimligi } from './rota/kural'
import { ROTA_TABLOSU } from './rota/tablo'
import type { RotaKaydi } from './rota/tipler'

/**
 * Telefon isteği tanıma ve varyant kapsamı (ALT-375). Proxy'de çalışır: yalnız başlık okur, veritabanı sorgusu YOK (kural 12).
 *
 * Tanıma sırası: (1) bot ise HER ZAMAN masaüstü (arama motoru içeriği ve başlıkları masaüstüyle aynı görür; telefon yalnız ilk
 * çizim düzenidir, içerik aynıdır); (2) `Sec-CH-UA-Mobile` varsa o (`?1` telefon; Chromium varsayılan gönderir, izin gerekmez);
 * (3) yoksa `User-Agent` (Safari/Firefox ipucu göndermez): iPhone/iPod, Android+Mobile, Windows Phone. Tablet (iPad, Android
 * tablet) telefon sayılmaz: bugünkü davranış (hidrasyondan sonra `matchMedia`) kalır.
 */

const BOT = /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|embedly|quora link preview|pinterest|yandex|duckduck|baidu|ahrefs|semrush|mj12|screaming frog/i
const TELEFON_UA = /iPhone|iPod|Windows Phone|(?=.*Android)(?=.*\bMobile\b)|Opera Mini|IEMobile/i

export function mobilIstekMi(basliklar: Headers): boolean {
  const ua = basliklar.get('user-agent') ?? ''
  if (BOT.test(ua)) return false
  const ipucu = basliklar.get('sec-ch-ua-mobile')
  if (ipucu === '?1') return true
  if (ipucu === '?0') return false
  return TELEFON_UA.test(ua)
}

/**
 * Varyant uygulanan adresler. Kapsam YOL ŞABLONLARIYLA, rota tablosundan üretilir (elle slug listesi yok; slug dil başına
 * farklıdır: `/tr/urunler` ↔ `/en/products`, `/tr/arama` ↔ `/en/search`, `/tr/hesap` ↔ `/en/account`):
 * - ana sayfa (`/tr`, `/en`);
 * - ürünler ve markalar bölümlerinin tümü: kök ve alt yollar (kategori/tür, grup, seri, model ve marka sayfaları aynı `[bolum]` rotasındadır);
 * - uygulama alanları: liste ve alan sayfaları (23 Aralık, Tasarım 375 ölçümü: liste CLS 0,0729, alan sayfası 0,1954);
 * - arama, hesap ve hesapla (sabit sayfalar; içeride TR adlı klasöre yazılır, bkz. `lib/rota/ic-yazim.ts`; hesapla 0,1207).
 * Yasal, teklif, auth, panel, bilgi merkezi ve öteki sabit sayfalar KAPSAM DIŞIDIR (bugünkü davranış: hidrasyondan sonra `matchMedia`;
 * ölçülen CLS 0). CLS'i 0 çıkan sayfa yalnız kapsam tam olsun diye eklenmez.
 * Tek kaynak: proxy'nin `varyantKapsamindaMi` kararı ile `next.config` yeniden yazım kuralları aynı kayıtlardan çıkar, ayrışamaz.
 */
export const VARYANT_KAPSAM_BOLUMLERI: readonly BolumKimligi[] = ['urunler', 'markalar', 'uygulama-alanlari']
/* Hesapla araç sayfaları da kapsamdadır (TSR-331, HS3-17): giriş gibi telefon düzeniyle çizilir; kimlikler araç kaydından gelir, kapalı araç girmez. */
/* Karşılaştır (URN-451): kapsam dışıyken telefonda ilk çizim masaüstü düzeniydi, hidrasyondan sonra `matchMedia` ile telefona geçilirken kabuk, çerez bandı ve alt bilgi
 * kayıyordu (yayında 0,0744 ve aralıklı; CI'da 0,3453). Telefon varyantıyla kabuk ilk çizimde telefon ölçüsünde gelir. */
export const VARYANT_KAPSAM_SABITLERI: readonly string[] = ['arama', 'hesap', 'hesapla', 'karsilastir', ...ACIK_ARACLAR.map((a) => a.adresKimligi)]

export interface VaryantKapsamKaydi {
  /** Dışarıdan görünen yol parçaları (dil öneki dahil). */
  readonly dis: readonly string[]
  /** İçeride çizilen klasör yolu parçaları (dil öneki dahil; sabit sayfalarda TR adlı klasör). */
  readonly ic: readonly string[]
  /** Alt yollar da kapsamda mı (`/tr/urunler/...`). */
  readonly alt: boolean
}

function yolParcalari(yol: string): string[] {
  return yol.split('/').slice(1)
}

/** Rota tablosundan kapsam kayıtları. Kapsamdaki sabit sayfa tabloda yoksa ya da şablonluysa fırlatır (sessiz kapsam kaybı olmasın). */
export function varyantKapsami(tablo: readonly RotaKaydi[] = ROTA_TABLOSU): VaryantKapsamKaydi[] {
  const kayitlar: VaryantKapsamKaydi[] = []
  for (const dil of DILLER) {
    kayitlar.push({ dis: [dil], ic: [dil], alt: false })
    for (const bolum of VARYANT_KAPSAM_BOLUMLERI) {
      const parcalar = [dil, BOLUMLER[bolum][dil]]
      kayitlar.push({ dis: parcalar, ic: parcalar, alt: true })
    }
  }
  for (const kimlik of VARYANT_KAPSAM_SABITLERI) {
    const kayit = tablo.find((k) => k.tur === 'sabit' && k.kimlik === kimlik)
    if (kayit === undefined) throw new Error(`mobil varyant: kapsamdaki sabit sayfa rota tablosunda yok: ${kimlik}`)
    for (const dil of DILLER) {
      const adres = kayit.adres[dil]
      if (adres === '') continue
      if (adres.includes('{')) throw new Error(`mobil varyant: şablonlu adres kapsama alınamaz: ${adres}`)
      const karar = icYazimKarari(adres)
      if (karar.tur === 'kapali') throw new Error(`mobil varyant: dış adres iç klasör yoluyla çakışıyor: ${adres}`)
      kayitlar.push({ dis: yolParcalari(adres), ic: yolParcalari(karar.tur === 'ic' ? karar.yol : adres), alt: false })
    }
  }
  return kayitlar
}

const KAPSAM: readonly VaryantKapsamKaydi[] = varyantKapsami()

/**
 * Proxy'nin telefon kararını `next.config` yeniden yazım kuralına taşıyan istek başlığı. Proxy her istekte önce siler, telefonsa `1` koyar;
 * istemcinin gönderdiği değer hiçbir zaman ulaşmaz. Kural: `telefonVaryantKurallari` (next.config).
 */
export const MOBIL_ISARET_BASLIGI = 'x-vh-mobil'

/**
 * `next.config` `rewrites().beforeFiles` kuralları: işaretli istekte dil parçası `tr` → `trm`, `en` → `enm` (görünen adres değişmez).
 * Hedef iç klasör yoludur (`/en/account` → `/enm/hesap`): yazım, kuralların zincirlenmesine güvenmez. Alt yollu kayıtlarda `:yol*` taşınır.
 */
export function telefonVaryantKurallari(
  kapsam: readonly VaryantKapsamKaydi[] = KAPSAM,
): { source: string; has: { type: 'header'; key: string; value: string }[]; destination: string }[] {
  return kapsam.map((k) => {
    const [dil = '', ...ic] = k.ic
    return {
      source: `/${k.dis.join('/')}${k.alt ? '/:yol*' : ''}`,
      has: [{ type: 'header' as const, key: MOBIL_ISARET_BASLIGI, value: '1' }],
      destination: `/${[`${dil}${MOBIL_VARYANT_EKI}`, ...ic].join('/')}${k.alt ? '/:yol*' : ''}`,
    }
  })
}

/** Yol dil önekli ve normalleştirilmiş (sondaki `/` yok) gelir; kapsam kayıtlarından biriyle eşleşiyorsa true. */
export function varyantKapsamindaMi(yol: string, kapsam: readonly VaryantKapsamKaydi[] = KAPSAM): boolean {
  const parcalar = yolParcalari(yol)
  return kapsam.some((k) => (k.alt ? parcalar.length >= k.dis.length : parcalar.length === k.dis.length) && k.dis.every((p, i) => p === parcalar[i]))
}

/** Tek ortam değişkeniyle kapatma anahtarı: `VENTHUB_MOBIL_VARYANT=0` (ya da `kapali`) varyantı kapatır; varsayılan AÇIK. */
export function varyantAcikMi(ham: string | undefined = process.env.VENTHUB_MOBIL_VARYANT): boolean {
  const deger = (ham ?? '').trim().toLowerCase()
  return !(deger === '0' || deger === 'kapali' || deger === 'false')
}
