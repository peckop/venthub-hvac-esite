import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { KABUK_ANAHTARLARI } from '@/components/kabuk'
import { SEO_ANAHTARLARI, YEDEK_METIN } from '@/components/panel/site-seo/metin'
import { SECIM_KAYDI_ANAHTARLARI } from '@/components/ds/product/SecimKaydi'
import { FORM_HATA_ANAHTARLARI } from '@/lib/hesap/form-dogrulama'
import { HESAP_HATA_ANAHTARLARI } from '@/lib/hesap/ortak'
import { RAF_ANAHTARLARI } from '@/lib/katalog/sayfa/anasayfa-metin'
import { TUR_TEKIL_ANAHTARLARI } from '@/lib/katalog/tur-sozcukleri'
import { metaMi } from '../scripts/sozluk-birlestir.mjs'
import { SITE_EK_CAKISMASI, SITE_EK_PARITESI, sozluk, type SozlukAnahtari } from './index'
import { DUZELTMELER } from './sozluk/duzeltme'
import { en } from './sozluk/en'
import { enEk, trEk } from './sozluk/site-ek'
import { tr } from './sozluk/tr'

/**
 * INV-YENI-SITE-SOZLUK-2 (ALT-261 Dalga 0, TSR-104): yeni sitenin kendi elle yazılan metinleri (`sozluk/site-ek.ts`).
 * Üretilmiş sözlüğün kapısı INV-YENI-SITE-SOZLUK-1'dir (sozluk.test.ts); bu kapı ek tarafıdır: ek üretilmişle ÇAKIŞMAZ
 * (üretilmişi sessizce ezmez), prototipte karşılığı olan bir metni YİNELEMEZ (site-ek dosya başı kural 3), TR/EN kümeleri
 * eşit, boş değer yok, kabuğun her anahtarı iki dilde sözlükte dolu. Her dedektör fikstürle de sınanır (pozitif ve negatif
 * çapa): yalnız "temiz çıktı" olsaydı bozuk dedektör de geçerdi.
 */

type Harita = Readonly<Record<string, string>>

const kesisim = (a: Harita, b: Harita): string[] => Object.keys(a).filter((anahtar) => Object.hasOwn(b, anahtar))
const kumeFarki = (a: Harita, b: Harita): string[] => Object.keys(a).filter((anahtar) => !Object.hasOwn(b, anahtar))
const bosDeger = (harita: Harita): string[] =>
  Object.entries(harita).filter(([, deger]) => deger.trim() === '').map(([anahtar]) => anahtar)

/**
 * Ek değeri, üretilmiş sözlükte AYNI DİLDE başka bir anahtarın değeriyle aynı mı (büyük-küçük harf dile göre yok sayılır).
 * Dönüş: ek anahtar → aynı değeri taşıyan üretilmiş anahtarlar. Boş dönüş = yineleme yok.
 */
function yinelenenler(ek: Harita, uretilmis: Harita, dil: 'tr' | 'en'): Record<string, string[]> {
  const kucuk = (metin: string) => metin.trim().toLocaleLowerCase(dil)
  const degerdenAnahtara = new Map<string, string[]>()
  for (const [anahtar, deger] of Object.entries(uretilmis)) {
    const k = kucuk(deger)
    const liste = degerdenAnahtara.get(k)
    if (liste) liste.push(anahtar)
    else degerdenAnahtara.set(k, [anahtar])
  }
  const sonuc: Record<string, string[]> = {}
  for (const [anahtar, deger] of Object.entries(ek)) {
    const ayni = degerdenAnahtara.get(kucuk(deger))
    if (ayni) sonuc[anahtar] = ayni
  }
  return sonuc
}

/**
 * Derleme zamanı: kabuğun her anahtarı sözlük anahtarıdır. `KABUK_ANAHTARLARI` değerleri tam dizgi türündedir (as const);
 * biri sözlükte yoksa bu atama tip hatasıdır (üretilmiş sözlükten bir anahtar kalkarsa da).
 */
const KABUK_SOZLUKTE: readonly SozlukAnahtari[] = Object.values(KABUK_ANAHTARLARI)

/** Kabuk anahtarlarından site-ek'te duranlar (`kabuk.` önekli) ve prototipten bağlananlar. */
const KABUK_EKTE = KABUK_SOZLUKTE.filter((anahtar) => anahtar.startsWith('kabuk.'))
const KABUK_PROTOTIPTE = KABUK_SOZLUKTE.filter((anahtar) => !anahtar.startsWith('kabuk.'))

/** DS kabuğunun (components/ds/shell/SiteShell.tsx) kendi metinleri: telefonla tarama eşleşme onayı (TSR-105, I18-7). Sahibi Dalga 0 kabuğu değil, DS kabuğudur. */
const DS_SHELL_EKTE = ['js.esles-onay', 'js.esles-onayla'] as const
/** Ana sayfa Bilgi Merkezi konu etiketleri (URN-212; `lib/katalog/sayfa/anasayfa-metin.ts` `RAF_ANAHTARLARI`): kullanım tipli, anahtar yoksa derleme kırmızıdır. */
const RAF_EKTE = Object.values(RAF_ANAHTARLARI)
/** Çerez bandının (components/kabuk/cerez-bandi.tsx) prototipte karşılığı olmayan metinleri (TSR-105 Dalga 1). */
const CEREZ_EKTE = ['cerez.taslak-aciklama'] as const
/** Ürün türü sayfasının tekil sayaç metni (URN-220; `lib/katalog/sayfa/tur-sayfasi-metin.ts`). */
/** Teklif iste formunun gönderim durumu metinleri (STS-45; `lib/teklif/form/gonderim-metinleri.ts`, sayfa `app/[lang]/(vitrin)/teklif-iste`). */
const TEKLIF_EKTE = [
  'teklifIste.gonderiliyor',
  'teklifIste.hata-genel',
  'teklifIste.hata-ag',
  'teklifIste.hata-tekrar',
  'teklifIste.hata-cok-istek',
  'teklifIste.hata-iletisim',
  'teklifIste.hata-kapali',
  'teklifIste.dosya-yok',
  'teklifIste.hata-liste-buyuk',
  'teklifIste.hata-adet-fazla',
  'teklifIste.hata-kalici',
  'teklifIste.uyari-sku',
  'teklifIste.hata-not-uzun',
  'teklifIste.hata-proje-adi-uzun',
  'teklifIste.hata-proje-notu-uzun',
  'teklifIste.hata-ihtiyac-uzun',
] as const
const TEKLIF_FORM_DIZINI = path.join(path.dirname(fileURLToPath(import.meta.url)), '../lib/teklif/form')
const TEKLIF_SAYFA_DIZINI = path.join(path.dirname(fileURLToPath(import.meta.url)), '../app/[lang]/(vitrin)/teklif-iste')
const TUR_EKTE = ['tur.n-urun-1', 'tur.belirtilmemis', 'tur.kanal-capi-agiz'] as const
/** Ürün kartı seri satırının kısa tekil tür adları (URN-403): `lib/katalog/tur-sozcukleri.ts` `TUR_TEKIL_ANAHTARLARI` ile birebir aynı küme. */
const TUR_TEKIL_EKTE = Object.values(TUR_TEKIL_ANAHTARLARI).filter((a) => a.startsWith('tur.tekil.'))
/** Uygulama alanları liste karosunun tekil sayı satırı (URN-233): `uygulama-alanlari-govdesi.tsx` içinde kullanılır. */
const UA_EKTE = ['ua.n-model-n-seri-1'] as const
const UA_GOVDE_YOLU = path.join(path.dirname(fileURLToPath(import.meta.url)), '../app/[lang]/(vitrin)/[bolum]/_bilesen/uygulama-alanlari-govdesi.tsx')
/** Geri arama panelinin gönderim kapalı metni (TSR-155, IL-25; `components/kabuk/geri-arama.tsx`). */
const GERI_ARAMA_EKTE = ['geriarama.kapali'] as const
/** Karşılaştır sayfasının hata metni (URN-270; `app/[lang]/(vitrin)/[bolum]/_bilesen/karsilastir.tsx`). */
const KARS_EKTE = ['karsilastir.hata', 'karsilastir.diger-ozellikler'] as const
const KARS_YOLU = path.join(path.dirname(fileURLToPath(import.meta.url)), '../app/[lang]/(vitrin)/[bolum]/_bilesen/karsilastir.tsx')
/** `karsilastir.diger-ozellikler` (KS-14 "Diğer özellikler" grubu adı) etiket kurucusunda kullanılır, tabloda değil. */
const KARS_ETIKET_YOLU = path.join(path.dirname(fileURLToPath(import.meta.url)), '../lib/katalog/sayfa/karsilastir-etiket.ts')
/** Model sayfası Ses bölümünün uzaklık söylemeyen katalog notu (URN-260; `lib/katalog/sayfa/model-metin.ts` ve `model-govdesi.tsx` kullanır). */
const SES_EKTE = ['ses.deger-notu-katalog'] as const
/** Ses ölçüm mesafesi anahtarları (URN-341): ÜRÜN kodu birleşince `model-metin.ts` okur; o zamana dek yalnız anahtar kümesi sınanır. */
const SES_MESAFE_EKTE = ['ses.etiket-lp', 'ses.etiket-lp-mesafe', 'ses.hucre-mesafe', 'ses.baslik-mesafe', 'ses.oda-satiri', 'ses.deger-notu-mesafe', 'ses.fark-alt-mesafe'] as const
/** Model sayfası kabul farkları (URN-281): Ø çipi (MD-14), garanti süresi boş değeri (MD-22), belge isteği bağlantısı (MD-51); `model-govdesi.tsx` kullanır. */
const MD_EKTE = ['md.cap-cip', 'md.belge-iste-ok'] as const
const MD_GOVDE_YOLU = path.join(path.dirname(fileURLToPath(import.meta.url)), '../app/[lang]/(vitrin)/[bolum]/_bilesen/model-govdesi.tsx')
/**
 * Bilgi Merkezi liste sayfasının üç metni (URN-204, BM-196): `bilgi-merkezi-govdesi.tsx` kullanır. `tx.e_destekKisa` ve `tx.e_destekAraPhN` destek ve belgeler
 * sayfalarıyla ortak anahtardır, EN değerleri başka sayfanın cümlesidir; Bilgi Merkezi kendi anahtarını alır. TR değerleri o anahtarlarla AYNI olduğundan yineleme
 * kuralının BU iki anahtar için TR'de adıyla istisnası vardır (`BM_TR_YINELEMESI`); başka yineleme hâlâ kırmızıdır.
 */
const BM_EKTE = ['ds.bm-liste-alt', 'ds.bm-ara', 'ds.bm-bos'] as const
/** Panel › Müşteri talepleri (STS-47): `components/satis-talep/metin.ts` listesi bu anahtarları taşır; sayfa ve liste kullanır. */
/** Panel Ürünler listesi (TSR-259): görünürlük durumları ve sayfa başlığı. */
const URUN_LISTE_EKTE = [
  'pu.henuz-acik-degil', 'pu.d-arsiv', 'pu.seri-yok', 'pn.site-seo',
  'lk.acilis', 'bk.alt', 'bk.urun-baslik', 'bk.k-urun-yeni', 'bk.k-urun-yeni-m', 'bk.k-aktar-stok', 'bk.k-aktar-stok-m', 'bk.k-fiyatlar', 'bk.k-fiyatlar-m', 'bk.k-fiyatlar-d',
] as const
const TALEP_EKTE = [
  'talep.imha.hic-kosmadi', 'talep.imha.gecikti', 'talep.imha.eksik', 'talep.imha.olculemedi', 'talep.okunamadi', 'talep.yetkisiz', 'talep.kesildi',
  'talep.suzgec-bos', 'talep.t-geri-arama',
  // Boş durum başlangıç kartları (STS-133): `bk.alt` Ürünler ile ortak (URUN_LISTE_EKTE), düğme adları `tl.ekle` ve `tk.yeni` (üretilmiş).
  'bk.talep-baslik', 'bk.k-talep-yeni', 'bk.k-talep-yeni-m', 'bk.k-site-satis', 'bk.k-site-satis-m', 'bk.k-site-satis-d', 'bk.k-teklif-yeni', 'bk.k-teklif-yeni-m', 'bk.k-teklif-yeni-d',
] as const
const TALEP_METIN_YOLU = path.join(path.dirname(fileURLToPath(import.meta.url)), '../components/satis-talep/metin.ts')
/** Hakkımızda yeni yazı (TSR-194, Recep kararı 22 Aralık): prototip sözlüğünde karşılığı yok; kullanım yeri `hakkimizda.tsx`. */
/** Panel ortak liste kalıbının metinleri (TSR-258; `components/panel/liste/metin.ts`, Tasarım dalı). */
const LISTE_EKTE = ['liste.excel', 'liste.excel-secili', 'liste.ozet-tablo', 'liste.ozet-sutun', 'liste.ozet-n', 'liste.bos-deger', 'liste.ozet-yok', 'liste.yukleniyor', 'liste.okunamadi', 'liste.yetkisiz', 'liste.toplu-kismen', 'liste.indir-iz-yazilamadi', 'liste.indir-yapilamadi', 'liste.gorunum-kaydet-ipucu'] as const
const HAK_EKTE = ['hak.giris', 'hak.bulursunuz-b', 'hak.bulursunuz-m', 'hak.kimler-b', 'hak.kimler-m', 'hak.kaynak-b', 'hak.kaynak-m', 'hak.sayilar-b', 'hak.iletisim-on', 'hak.iletisim-bag'] as const
/** Müşteri teklif onay ekranı (STS-52, TSR-200): prototipte karşılığı olmayan üç metin; `components/teklif-onay` kullanır. */
const TEKLIF_ONAY_EKTE = ['teklifOnay.satis-sorumlusu', 'teklifOnay.kalem-1', 'teklifOnay.gonderim-kapali', 'teklifOnay.kdv-haric-toplam', 'teklifOnay.surum-degisti', 'teklifOnay.kabul-beklemede'] as const
/** Sepet ve ödeme metinleri (URN-353, SE-10; `sp.fiyat*` üçü TSR-266'da üretilmiş sözlüğe geçti): kullanım yeri `components/sepet` (`components/sepet/metin.test.ts` öksüzlüğü ölçer). */
const SEPET_EKTE = ['odeme.henuz-acik-degil', 'odeme.gonderim-hata-baslik', 'odeme.gonderim-hata', 'odeme.gonderim-belirsiz-baslik', 'odeme.gonderim-belirsiz'] as const
/** Ürün kartı sayfa metni (TASARIM, #3740): kullanım yeri `components/panel/urunler` (kart-metin.ts; geçici tablo bu anahtarlar gelince silindi). */
const PK_EKTE = ['pk.kod-degistir', 'pk.unopim-firma', 'pk.teknik-ham-not', 'pk.okunamadi', 'pk.yetkisiz', 'pk.yeni-henuz',
  'pk.h-gecersiz', 'pk.h-genel', 'pk.kayit-yapilamadi', 'pk.kayit-ag', 'pk.eski-surum', 'pk.degisikliklerim', 'pk.degisikliklerim-not', 'pk.yok-artik',
  'pk.seri-yok', 'pk.kod-ac', 'pk.madde-ac', 'pk.kaydediliyor', 'pk.teknik-salt'] as const
/** DS `SecimKaydi`'nin (TSR-119) siteye özgü üç anahtarı; kullanım yeri DS bileşeninin `SECIM_KAYDI_ANAHTARLARI` listesidir. */
/** Panel › Ayarlar › Firma bilgileri (TSR-256): components/panel/ayar (firma-metin.ts) kullanır. */
const FB_EKTE = ['fb.okunamadi', 'fb.yetkisiz', 'fb.gecersiz', 'fb.eski', 'fb.kayit-ag', 'fb.kayit-hata', 'fb.kayit-yetkisiz'] as const
/** Panel › Mağaza ayarları (TSR-263): components/panel/ayar (magaza-metin.ts) kullanır. */
const MA_EKTE = ['ma.kip-istek', 'ma.satis-simdi', 'ma.satis-not', 'ma.satis-okunamadi', 'fb.magaza-okunamadi', 'fb.magaza-yetkisiz'] as const
/** Panel › Sayfalar liste notu (TSR-261): app/[lang]/(panel)/panel/sayfalar kullanır. */
const SY_EKTE = ['sy.kodda-sayfalar'] as const
/** Ortak yazma parçaları (STS-115; `components/panel/yazma-ortak`): neden alanı, geçiş düğmesi, hata kodu iletileri; ekranlar `sy.` önekini atıp metin olarak verir. */
const YAZMA_EKTE = ['sy.neden', 'sy.neden-yardim', 'sy.neden-sayac', 'sy.neden-zorunlu', 'sy.neden-gecersiz', 'sy.henuz-acik', 'sy.onayla', 'sy.hata-eski', 'sy.hata-yok', 'sy.hata-yetkisiz', 'sy.hata-gecis', 'sy.hata-ag', 'sy.hata-kayit', 'sy.hata-dogrulama'] as const
/** Site kullanıcıları "Rolü kaydet" (STS-113 yazma dilimi): `app/[lang]/(panel)/panel/uyeler/metin-dilden.ts` kullanır; ortak hata iletileri YAZMA_EKTE'dedir. */
const UYE_YAZMA_EKTE = ['sy.uye-hata-son-sahip', 'sy.uye-hata-kendi-rol', 'sy.uye-hata-yetkisiz', 'sy.uye-rol-kaydedildi', 'sy.uye-rol-onay', 'sy.uye-rol-onay-ver'] as const
/** Panel › Yazılar liste kipi (TSR-262): app/[lang]/(panel)/panel/yazilar (metin-dilden.ts) kullanır. */
const YZ_EKTE = ['yz.d-arsiv', 'yz.yalniz-yayinda', 'yz.liste-bos', 'yz.hic-yok'] as const
/** Panel › Fiyatlar kur kartı bayatlık uyarısı (URN-376; kullanım yeri `app/[lang]/(panel)/panel/fiyatlar/bolumler.tsx`, `metin.ts` listesi). */
/** Panel › Site siparişleri okuma ekranı (STS-107; `app/[lang]/(panel)/panel/site-siparisleri/metin-dilden.ts`). */
/** Panel › Site › Site kullanıcıları okuma ekranı (STS-113; `app/[lang]/(panel)/panel/uyeler/metin-dilden.ts`); `sy.goruntuleme-yok` KUPON_EKTE içinde (ortak). */
const UYE_EKTE = ['sy.alt-uye', 'sy.bos-uye', 'sy.bos-ac-uye', 'sy.s-musteri', 'sy.s-personel', 'sy.kayit-v', 'sy.personel-git', 'sy.rol-super_admin', 'sy.rol-moderator', 'sy.rol-viewer', 'sy.rol-kaydet', 'sy.askiya-al', 'sy.uye-kesildi'] as const
/** Panel › Kullanıcılar (personel ve roller; STS-126): `app/[lang]/(panel)/panel/kullanicilar/metin-dilden.ts` kullanır. */
const KULLANICI_EKTE = ['sy.ku-yalniz-sahip', 'sy.ku-s-rol', 'sy.ku-kesildi', 'sy.ku-bos', 'sy.ku-bos-ac', 'sy.ku-sec', 'sy.ku-sec-kapali', 'sy.ku-tumunu-sec','sy.ku-toplu-rol', 'sy.ku-toplu-uygula','sy.ku-toplu-onay', 'sy.ku-toplu-ozet', 'sy.ku-toplu-hatali', 'sy.ku-toplu-sinir', 'sy.ku-hata-sahip', 'sy.ku-eposta-yok', 'sy.ku-csv-not', 'sy.ku-csv-indi', 'sy.ku-csv-kesildi', 'sy.ku-csv-hata-iz', 'sy.ku-csv-hata'] as const
/** Panel › Site › Kuponlar okuma ekranı (STS-112; `app/[lang]/(panel)/panel/kuponlar/metin-dilden.ts`) ve 42501 "görüntüleme yetkisi yok" metni (kuponlar + site-siparisleri). */
const KUPON_EKTE = ['sy.goruntuleme-yok', 'sy.alt-kupon', 'sy.s-aktif', 'sy.s-pasif', 'sy.pasif', 'sy.bos-kupon', 'sy.bos-ac-kupon', 'sy.yeni-kupon', 'sy.tur-percent', 'sy.tur-fixed', 'sy.yuzde-v', 'sy.tutar-v', 'sy.gecerlilik-v', 'sy.kullanim-v', 'sy.enaz-v', 'sy.dene', 'sy.dene-ac', 'sy.dene-ok', 'sy.dene-not_applicable', 'sy.dene-zero_discount', 'sy.dene-gecersiz', 'sy.f-tur', 'sy.f-deger', 'sy.f-baslangic', 'sy.f-bitis', 'sy.f-sinir', 'sy.f-enaz', 'sy.f-dene', 'sy.kupon-kesildi'] as const
/** Panel › Site › İadeler okuma ekranı (`app/[lang]/(panel)/panel/iadeler/metin-dilden.ts`). */
const IADE_EKTE = ['sy.alt-iade', 'sy.bos-iade', 'sy.bos-ac-iade', 'sy.d-requested', 'sy.d-received', 'sy.e-refunded', 'sy.yeni-iade', 'sy.sip-git', 'sy.f-iade-tutar', 'sy.iade-sip', 'sy.iade-baslik', 'sy.iade-sip-okunamadi', 'sy.iade-kesildi', 'sy.iade-tarihler', 'sy.t-isleme'] as const
/** Panel › Site › İadeler tutar ve iç not bağlaması (STS-111); iç not başlığı ve boş hâli SIPARIS_EKTE'de (sy.f-not, sy.not-yok). */
const IADE_BAGLAMA_EKTE = ['sy.i-tutar'] as const
/** Kart özet satırı metinleri (STS-125; prototip PanelSite.dc.html:74 ve :88): kapalı iade kartında tutar, sipariş kartında kupon ve kargo. */
const STS125_OZET_EKTE = ['sy.iade-tutar-v', 'sy.kupon-v', 'sy.kargo-v'] as const
/** Panel › Site › Kuponlar işlem geçmişi bağlaması (STS-112); başlık, boş hâl ve okunamadı SIPARIS_EKTE'de (sy.gecmis, sy.gecmis-yok, sy.gecmis-okunamadi). */
const KUPON_BAGLAMA_EKTE = ['sy.k-gecmis-goster', 'sy.k-a-insert', 'sy.k-a-update', 'sy.k-a-delete', 'sy.k-a-diger', 'sy.k-f-durum', 'sy.k-f-sinir', 'sy.k-fark', 'sy.k-fark-yeni'] as const
const SIPARIS_EKTE = ['sy.alt-siparis', 'sy.bos-siparis', 'sy.bos-ac-siparis', 'sy.s-acik', 'sy.s-kargo', 'sy.s-bitti', 'sy.o-failed', 'sy.o-partial_refunded', 'sy.e-processing', 'sy.e-shipped', 'sy.odeme-kart', 'sy.teslim-kargo', 'sy.misafir', 'sy.kalem', 'sy.notlar', 'sy.not-yok', 'sy.gecmis', 'sy.gecmis-yok', 'sy.f-not', 'sy.f-takip', 'sy.iade-ac', 'sy.erp-ac', 'sy.son-durum', 'sy.yetki-yok', 'sy.siparis-kesildi', 'sy.gecmis-okunamadi', 'sy.notlar-okunamadi'] as const
/** Panel ana sayfa uyarı kartı başlıkları (prototip satış sözlüğü, metin aynen; Tasarım ölçümü için; kullanım yeri ana sayfa bağlanınca). */
const BD_KART_EKTE = ['bd.k-gorev', 'bd.k-izlenen', 'bd.k-bekleyen'] as const
const FIYAT_EKTE = ['pf.kur-bayat'] as const
const TEKNIK_EKTE = ['pt.bos'] as const
const SECIM_EKTE = ['secim.yontem-debi', 'secim.hukum-buyuk', 'secim.hukum-yok'] as const
/** Giriş, kayıt ve şifre yenileme ekranları (STS-57; `app/[lang]/(vitrin)/auth`): ekran kaynağında geçer (öksüz yok, aşağıdaki test). */
const AUTH_EKTE = [
  'gr.h-sunucu',
  'gr.h-cok-deneme',
  'gr.h-baglanti',
  'auth.h-ad',
  'auth.kvkk-onay',
  'auth.h-sifre-kural',
  'auth.sifre-kural-baslik',
  'auth.kural-uzunluk',
  'auth.kural-kucuk',
  'auth.kural-buyuk',
  'auth.kural-rakam',
  'auth.kural-sembol',
  'auth.kural-eksik',
  'auth.kayit-gonderildi',
  'auth.unuttum-ac',
  'auth.unuttum-gonderildi',
] as const
/** Panel › Site kupon, sipariş ve iade yazma işlevleri (STS-115): ortak "Yenile" (`lib/panel/yazma-ortak/metin.ts`) ve kupon formu/geri bildirim metinleri (`app/[lang]/(panel)/panel/kuponlar`, `site-siparisleri`, `iadeler`). */
const STS115_YAZMA_EKTE = ['sy.yenile', 'sy.kupon-yeni-baslik', 'sy.kupon-not', 'sy.kupon-duzen-not', 'sy.kupon-kod-var', 'sy.alan-gecersiz', 'sy.oldu-kupon', 'sy.oldu-islem'] as const
/** Panel › Site › Arama motoru ve Yönlendirmeler (URN-390): `components/panel/site-seo/metin.ts` `SEO_ANAHTARLARI` listesi bu yedi anahtarı taşır; metinler `YEDEK_METIN`'den AYNEN. */
const SEO_EKTE = ['seo.alt-okunur', 'yon.alt-okunur', 'seo.salt-okunur', 'yon.salt-okunur', 'seo.aciklama-yok', 'yon.t-308', 'yon.t-410'] as const
const AUTH_DIZINI = path.join(path.dirname(fileURLToPath(import.meta.url)), '../app/[lang]/(vitrin)/auth')
const TEKLIF_ONAY_DIZINI =path.join(path.dirname(fileURLToPath(import.meta.url)), '../components/teklif-onay')
const BM_YOLU = path.join(path.dirname(fileURLToPath(import.meta.url)), '../app/[lang]/(vitrin)/[bolum]/_bilesen/bilgi-merkezi-govdesi.tsx')
// `hesap.durum.iade_edildi` (ödeme iadesi, prototip `sy.o-refunded`): TR değeri `es.d-iade` ile aynı, EN karşılığı farklıdır (`es.d-iade` "Returned", bu "Refunded"); adıyla istisna.
// `ia.hd-hata` (içe aktarma hata dosyasının sütun başlığı, prototip hataCsv): "hata" küçük harfli dosya başlığıdır; `eb.d-hata` ("Hata") ekran etiketi, yalnız büyük-küçük harf farkı; adıyla istisna.
const BM_TR_YINELEMESI = { 'ds.bm-liste-alt': ['tx.e_destekKisa'], 'ds.bm-ara': ['tx.e_destekAraPhN'], 'hesap.durum.iade_edildi': ['es.d-iade'], 'ia.hd-hata': ['eb.d-hata'] }
/**
 * Kart seri satırının tür adı (URN-403): üç TR değer üretilmiş sözlükte yalnız BÜYÜK-KÜÇÜK HARF farkıyla var (`ds.bul-cihaz-*` küçük harfli arama etiketi,
 * `jf.baslik` sayfa başlığı); kartta sözcük başı büyük yazılır ve o anahtarlar başka bağlamdadır. EN'de dört değer de yalnız büyük-küçük harf farkıyla var
 * (`TUR_TEKIL_EN_YINELEMESI`).
 */
const TUR_TEKIL_EN_YINELEMESI = {
  'tur.tekil.duct-fans': ['js.Kanal fanı', 'tx.e_kanalFani'],
  'tur.tekil.electric-duct-heaters': ['ds.bk-el-elektrikliIsitici'],
  'tur.tekil.frequency-converters': ['ds.bul-cihaz-frekans'],
  'tur.tekil.jet-fans': ['jf.baslik'],
}
const TUR_TEKIL_TR_YINELEMESI = { 'tur.tekil.frequency-converters': ['ds.bul-cihaz-frekans'], 'tur.tekil.jet-fans': ['jf.baslik'], 'tur.tekil.speed-controllers': ['ds.bul-cihaz-anahtar'] }
// `bk.k-aktar-stok` (Ürünler boş katalog kartı, prototip metni): EN değeri "Import from Excel" `pu.ak-baslik` ile aynı, TR değerleri farklıdır
// ("Excel'den içe aktarın" ≠ "Excel ile içe aktar"); prototip her iki metni de kendi yerinde taşır; adıyla istisna.
// `ia.hd-hata` EN "error" (hata dosyası sütun başlığı) ile `eb.d-hata` "Error" yalnız büyük-küçük harf farkıyla aynı; adıyla istisna.
const URUN_AKTAR_EN_YINELEMESI = { 'bk.k-aktar-stok': ['pu.ak-baslik'], 'ia.hd-hata': ['eb.d-hata'] }
// `ds.raf-verimlilik` (Bilgi Merkezi konu etiketi, prototip `bilgi-merkezi-one-cikan.json` raf: tr "Verimlilik", en "Efficiency"): EN değeri `t.verim` ile aynı,
// TR değerleri farklıdır ("Verimlilik" ≠ "Verim"); tek anahtar iki dilde kullanıldığı için TR'yi `t.verim`e bağlamak olmaz; adıyla istisna.
const RAF_EN_YINELEMESI = { 'ds.raf-verimlilik': ['t.verim'] }
// `bk.k-teklif-yeni-d` (Talepler boş durum kartı, prototip sözlük-ek: tr "Teklif aç", en "New quote"): EN değeri `tk.yeni` ile aynı, TR değerleri farklıdır
// ("Teklif aç" ≠ "Yeni teklif"); tek anahtar iki dilde kullanıldığı için TR'yi `tk.yeni`ye bağlamak olmaz; adıyla istisna.
const TEKLIF_AC_EN_YINELEMESI = { 'bk.k-teklif-yeni-d': ['bl.yeni-teklif', 'cp.y-teklif', 'tk.yeni', 'tt.yeni'] }
const SES_METIN_YOLU = path.join(path.dirname(fileURLToPath(import.meta.url)), '../lib/katalog/sayfa/model-metin.ts')
const GERI_ARAMA_YOLU = path.join(path.dirname(fileURLToPath(import.meta.url)), '../components/kabuk/geri-arama.tsx')
const TUR_METIN_YOLU = path.join(path.dirname(fileURLToPath(import.meta.url)), '../lib/katalog/sayfa/tur-sayfasi-metin.ts')
const CEREZ_BANDI_YOLU = path.join(path.dirname(fileURLToPath(import.meta.url)), '../components/kabuk/cerez-bandi.tsx')
/**
 * Hesabım ekranlarının (components/hesap/**, STS-27) prototipte karşılığı olmayan metinleri. Hesabım servislerinin hata
 * anahtarları (`hesap.hata.*`, lib/hesap/ortak.ts `HESAP_HATA_ANAHTARLARI`) ve form hata anahtarları (lib/hesap/form-dogrulama.ts)
 * buradadır; kalan hesabım metni prototipin mevcut anahtarlarına bağlıdır (components/hesap/metin.ts), yinelenmez.
 */
const HESAP_EKTE = [
  'hesap.hata.oturum_yok',
  'hesap.hata.yetki_yok',
  'hesap.hata.ag',
  'hesap.hata.genel',
  'hesap.hata.gecersiz_girdi',
  'hesap.hata.bulunamadi',
  'hesap.form.duzelt',
  'hesap.form.uzun',
  'hesap.adres.silindi',
  'hesap.fatura.hata.ulke',
  'hesap.fatura.hata.tur_ad',
  'hesap.fatura.hata.vkn',
  'hesap.durum.para_iade',
  'hesap.durum.odeme_alinamadi',
  'hesap.durum.iade_edildi',
  'hesap.durum.kismen_iade',
  'hesap.sayi.okunamadi',
  'hesap.liste.okunamadi',
  'hesap.cikis.kullanilamaz',
  'hesap.cikis.hata',
  'hesap.cikis.giris',
] as const
/** Ürünler içe aktarma (URN-408): dosya kapısı, uyarılar, hata dosyası; `lib/panel/urunler/ice-aktar/metin.ts` tablosuna bağlı (metin.test.ts). */
const IA_EKTE = [
  'ia.hata-indir',
  'ia.hd-hata',
  'ia.hd-satir',
  'ia.red-bos',
  'ia.red-boyut',
  'ia.red-cok-satir',
  'ia.red-kod-sutunu',
  'ia.red-okunamadi',
  'ia.red-tekrar-baslik',
  'ia.red-tirnak',
  'ia.red-uzanti',
  'ia.uy-taninmayan',
  'ia.uy-teknik-secim',
  'ia.uy-teknik-sayi',
  'ia.uy-yazilmayan',
  'ia.yazim-arsiv',
  'ia.yazim-kismi',
  'ia.yazim-teknik',
  'ia.yazim-yayin',
  'ia.yh-ag',
  'ia.yh-arsiv',
  'ia.yh-dogrulama',
  'ia.yh-eski',
  'ia.yh-kayit',
  'ia.yh-var',
  'ia.yh-yazilmadi',
  'ia.yh-yeni-seri',
  'ia.yh-yetkisiz',
  'ia.yh-yok',
  'pu.h-uzun',
] as const
const HESAP_BILESEN_DIZINI = path.join(path.dirname(fileURLToPath(import.meta.url)), '../components/hesap')
const SITESHELL_YOLU = path.join(path.dirname(fileURLToPath(import.meta.url)), '../components/ds/shell/SiteShell.tsx')

describe('INV-YENI-SITE-SOZLUK-2: site-ek (elle yazılan yeni site metinleri)', () => {
  it('üretilmiş sözlükle ÇAKIŞMAZ: hem derleme mührü hem çalışma zamanı, iki dilde', () => {
    expect(SITE_EK_CAKISMASI).toBe(true)
    expect(kesisim(trEk, tr)).toEqual([])
    expect(kesisim(enEk, en)).toEqual([])
    // Üretilmiş sözlükte hiç `kabuk.` önekli anahtar yok: önek yüzeye aittir, prototipten gelen anahtarla karışmaz.
    expect(Object.keys(tr).filter((anahtar) => anahtar.startsWith('kabuk.'))).toEqual([])
    expect(Object.keys(en).filter((anahtar) => anahtar.startsWith('kabuk.'))).toEqual([])
  })

  it('çakışma dedektörü gerçekten yakalar (negatif çapa): üretilmiş bir anahtarı taşıyan ek kesişimde görünür', () => {
    expect(kesisim({ 'js.Tekliflerim': 'x', 'kabuk.yeni': 'y' }, tr)).toEqual(['js.Tekliflerim'])
    expect(kesisim({ 'kabuk.yeni': 'y' }, tr)).toEqual([])
  })

  it('prototipte karşılığı olan metin YİNELENMEZ: ek değerler üretilmiş sözlükte aynı dilde başka anahtarın değeri değil', () => {
    expect(yinelenenler(trEk, tr, 'tr')).toEqual({ ...BM_TR_YINELEMESI, ...TUR_TEKIL_TR_YINELEMESI })
    expect(yinelenenler(enEk, en, 'en')).toEqual({ ...URUN_AKTAR_EN_YINELEMESI, ...RAF_EN_YINELEMESI, ...TEKLIF_AC_EN_YINELEMESI, ...TUR_TEKIL_EN_YINELEMESI })
    // İstisna listesi büyümez: yeni bir istisna bu satırı bilerek değiştirmeyi gerektirir (kuralın kendisi gevşetilmez).
    expect(Object.keys(URUN_AKTAR_EN_YINELEMESI)).toEqual(['bk.k-aktar-stok', 'ia.hd-hata'])
    expect(Object.keys(RAF_EN_YINELEMESI)).toEqual(['ds.raf-verimlilik'])
    expect(Object.keys(TEKLIF_AC_EN_YINELEMESI)).toEqual(['bk.k-teklif-yeni-d'])
    expect(Object.keys(BM_TR_YINELEMESI)).toHaveLength(4)
    expect(Object.keys(TUR_TEKIL_TR_YINELEMESI)).toHaveLength(3)
    expect(Object.keys(TUR_TEKIL_EN_YINELEMESI)).toHaveLength(4)
  })

  it('yineleme dedektörü gerçekten yakalar (negatif çapa): ilk sürümdeki beş yineleme kırmızı olurdu', () => {
    // İlk sürümde site-ek'te duran TR metinleri; her biri üretilmiş sözlükte hazırdı.
    const eskiTr = { 'kabuk.icerigeAtla': 'İçeriğe geç', 'kabuk.menu': 'Menü', 'kabuk.dilSecici': 'Dil', 'kabuk.panelGezinme': 'Panel menüsü', 'kabuk.panelKirinti': 'Konum' }
    const bulunanTr = yinelenenler(eskiTr, tr, 'tr')
    expect(Object.keys(bulunanTr).sort()).toEqual(Object.keys(eskiTr).sort())
    expect(bulunanTr['kabuk.icerigeAtla']).toContain('pn.icerige-gec')
    expect(bulunanTr['kabuk.menu']).toContain('pn.menu-kisa')
    expect(bulunanTr['kabuk.dilSecici']).toContain('f.dil')
    expect(bulunanTr['kabuk.panelGezinme']).toContain('pn.menu')
    expect(bulunanTr['kabuk.panelKirinti']).toContain('tx.e_konumN')
    const bulunanEn = yinelenenler({ 'kabuk.icerigeAtla': 'Skip to content', 'kabuk.panelKirinti': 'BREADCRUMB' }, en, 'en')
    expect(bulunanEn['kabuk.icerigeAtla']).toContain('pn.icerige-gec')
    expect(bulunanEn['kabuk.panelKirinti']).toContain('tx.e_konumN')
    // Özgün metin yinelenmez.
    expect(yinelenenler({ 'kabuk.yeni': 'Hiçbir yerde olmayan metin 7' }, tr, 'tr')).toEqual({})
  })

  it('TR ve EN anahtar kümeleri eşit (iki yönde); derleme mührü doğru', () => {
    expect(SITE_EK_PARITESI).toBe(true)
    expect(kumeFarki(trEk, enEk)).toEqual([])
    expect(kumeFarki(enEk, trEk)).toEqual([])
    expect(Object.keys(trEk).length).toBeGreaterThan(0)
    expect(kumeFarki({ a: 'x', b: 'y' }, { a: 'x' })).toEqual(['b'])
  })

  it('boş ya da yalnız-boşluk değer yok; alt çizgi önekli (meta) anahtar yok', () => {
    expect(bosDeger(trEk)).toEqual([])
    expect(bosDeger(enEk)).toEqual([])
    expect(Object.keys(trEk).filter(metaMi)).toEqual([])
    expect(Object.keys(enEk).filter(metaMi)).toEqual([])
    expect(bosDeger({ a: '', b: ' ', c: ' ', d: 'x' })).toEqual(['a', 'b', 'c'])
  })

  it('kabuk anahtarları: beşi prototipteki mevcut anahtara bağlı (iki dilde dolu, site-ek dışında), ikisi site-ek\'te', () => {
    expect(KABUK_SOZLUKTE).toHaveLength(7)
    expect([...KABUK_PROTOTIPTE].sort()).toEqual(['f.dil', 'pn.icerige-gec', 'pn.menu', 'pn.menu-kisa', 'tx.e_konumN'])
    expect([...KABUK_EKTE].sort()).toEqual(['kabuk.panelAraclar', 'kabuk.vitrinGezinme'])
    for (const anahtar of KABUK_PROTOTIPTE) {
      expect(Object.hasOwn(tr, anahtar), `tr ${anahtar}`).toBe(true)
      expect(Object.hasOwn(en, anahtar), `en ${anahtar}`).toBe(true)
      expect(Object.hasOwn(trEk, anahtar), `trEk ${anahtar}`).toBe(false)
      expect(Object.hasOwn(enEk, anahtar), `enEk ${anahtar}`).toBe(false)
    }
    // Site-ek'te kabuk tarafından kullanılmayan (öksüz) anahtar kalmaz.
    // Her bölüm sabiti kendi satırında ve alfabetik; farklı PR'lar farklı satıra eklenir, git çakışmaz.
    const BUTUN_EKTE = [
      ...AUTH_EKTE,
      ...BM_EKTE,
      ...CEREZ_EKTE,
      ...DS_SHELL_EKTE,
      ...FB_EKTE,
      ...FIYAT_EKTE,
      ...GERI_ARAMA_EKTE,
      ...HAK_EKTE,
      ...HESAP_EKTE,
      ...IA_EKTE,
      ...KABUK_EKTE,
      ...KARS_EKTE,
      ...KULLANICI_EKTE,
      ...LISTE_EKTE,
      ...MA_EKTE,
      ...MD_EKTE,
      ...PK_EKTE,
      ...RAF_EKTE,
      ...SECIM_EKTE,
      ...SEPET_EKTE,
      ...SES_EKTE,
      ...SES_MESAFE_EKTE,
      ...IADE_EKTE,
      ...IADE_BAGLAMA_EKTE,
      ...STS125_OZET_EKTE,
      ...KUPON_BAGLAMA_EKTE,
      ...SIPARIS_EKTE,
      ...UYE_EKTE,
      ...UYE_YAZMA_EKTE,
      ...KUPON_EKTE,
      ...SY_EKTE,
      ...TALEP_EKTE,
      ...TEKLIF_EKTE,
      ...TEKLIF_ONAY_EKTE,
      ...TEKNIK_EKTE,
      ...TUR_EKTE,
      ...TUR_TEKIL_EKTE,
      ...UA_EKTE,
      ...URUN_LISTE_EKTE,
      ...YAZMA_EKTE,
      ...YZ_EKTE,
      ...STS115_YAZMA_EKTE,
      ...SEO_EKTE,
      ...BD_KART_EKTE,
    ].sort()
    expect(Object.keys(trEk).sort()).toEqual(BUTUN_EKTE)
    expect(Object.keys(enEk).sort()).toEqual(BUTUN_EKTE)
  })

  it('seo ve yon ek anahtarları site-seo/metin.ts listesinde, iki dilde dolu ve metinleri yedek tablodan AYNEN gelir (URN-390)', () => {
    for (const anahtar of SEO_EKTE) {
      expect(SEO_ANAHTARLARI.includes(anahtar), `${anahtar} SEO_ANAHTARLARI'nda`).toBe(true)
      expect(trEk[anahtar], `${anahtar} TR`).toBe(YEDEK_METIN[anahtar]?.tr)
      expect(enEk[anahtar], `${anahtar} EN`).toBe(YEDEK_METIN[anahtar]?.en)
      expect(trEk[anahtar].trim()).not.toBe('')
      expect(enEk[anahtar].trim()).not.toBe('')
    }
  })

  it('talepler sayfası anahtarları metin.ts listesinde, iki dilde dolu ve imha uyarısı 36 saati söyler (STS-47)', () => {
    const kaynak = readFileSync(TALEP_METIN_YOLU, 'utf8')
    for (const anahtar of TALEP_EKTE) {
      expect(kaynak.includes("'" + anahtar + "'"), 'metin.ts ' + anahtar).toBe(true)
      expect(sozluk('tr')[anahtar]?.trim(), 'tr ' + anahtar).toBeTruthy()
      expect(sozluk('en')[anahtar]?.trim(), 'en ' + anahtar).toBeTruthy()
    }
    expect(sozluk('tr')['talep.imha.gecikti']).toContain('36 saat')
    expect(sozluk('en')['talep.imha.gecikti']).toContain('36 hours')
  })

  it('karşılaştır hata anahtarı karsilastir.tsx içinde kullanılır ve iki dilde dolu', () => {
    const kaynak = readFileSync(KARS_YOLU, 'utf8') + readFileSync(KARS_ETIKET_YOLU, 'utf8')
    for (const anahtar of KARS_EKTE) {
      expect(kaynak.includes(`'${anahtar}'`), `karsilastir ${anahtar}`).toBe(true)
      expect(sozluk('tr')[anahtar]?.trim(), `tr ${anahtar}`).toBeTruthy()
      expect(sozluk('en')[anahtar]?.trim(), `en ${anahtar}`).toBeTruthy()
    }
  })

  it('Bilgi Merkezi liste anahtarları bilgi-merkezi-govdesi.tsx içinde kullanılır, iki dilde dolu; EN karşılıkları destek sayfası cümlesi değildir (BM-196)', () => {
    const kaynak = readFileSync(BM_YOLU, 'utf8')
    // 24 Aralık (OPS): görünen alt başlık prototipteki `tx.e_destekKisa`; `ds.bm-liste-alt` yalnız bilgi-merkezi.tsx'te meta açıklamadadır.
    const ustKaynak = readFileSync(BM_YOLU.replace('bilgi-merkezi-govdesi.tsx', 'bilgi-merkezi.tsx'), 'utf8')
    for (const anahtar of BM_EKTE) {
      const yer = anahtar === 'ds.bm-liste-alt' ? ustKaynak : kaynak
      expect(yer.includes(`'${anahtar}'`), `bilgi-merkezi ${anahtar}`).toBe(true)
      expect(sozluk('tr')[anahtar]?.trim(), `tr ${anahtar}`).toBeTruthy()
      expect(sozluk('en')[anahtar]?.trim(), `en ${anahtar}`).toBeTruthy()
    }
    expect(sozluk('en')['ds.bm-liste-alt']).not.toMatch(/datasheets/i)
    expect(sozluk('en')['ds.bm-ara']).not.toMatch(/documents/i)
  })

  it('model Ses bölümünün katalog notu model-metin.ts içinde kullanılır ve hiçbir dilde ölçüm uzaklığı yazmaz (URN-260)', () => {
    const kaynak = readFileSync(SES_METIN_YOLU, 'utf8')
    for (const anahtar of SES_EKTE) expect(kaynak.includes(`'${anahtar}'`), `model-metin ${anahtar}`).toBe(true)
    for (const dil of ['tr', 'en'] as const) expect(sozluk(dil)['ses.deger-notu-katalog']).not.toMatch(/\b\d+(?:[.,]\d+)?\s*m\b/)
  })

  it('model sayfasının üç kabul anahtarı model-govdesi.tsx içinde kullanılır ve iki dilde doğru değeri taşır (URN-281)', () => {
    const kaynak = readFileSync(MD_GOVDE_YOLU, 'utf8')
    for (const anahtar of MD_EKTE) expect(kaynak.includes(`'${anahtar}'`), `model-govdesi ${anahtar}`).toBe(true)
    expect(sozluk('tr')['md.cap-cip']).toBe('Ø {n} mm')
    expect(sozluk('tr')['md.belge-iste-ok']).toBe('Belge iste →')
    expect(sozluk('en')['md.belge-iste-ok']).toBe('Request a document →')
  })

  it('ürün türü sayfasının tekil sayaç anahtarı tur-sayfasi-metin.ts içinde kullanılır ve iki dilde doğru tekildir', () => {
    const kaynak = readFileSync(TUR_METIN_YOLU, 'utf8')
    for (const anahtar of TUR_EKTE) expect(kaynak.includes(`'${anahtar}'`), `tur-sayfasi-metin ${anahtar}`).toBe(true)
    expect(sozluk('tr')['tur.n-urun-1']).toBe('1 ürün')
    expect(sozluk('en')['tur.n-urun-1']).toBe('1 product')
    // TR-72/74: süzgeçte değeri olmayan modellerin seçeneği "Belirtilmemiş" (prototipteki `eb.tur-yok` "Belirtilmedi" değildir).
    expect(sozluk('tr')['tur.belirtilmemis']).toBe('Belirtilmemiş')
    expect(sozluk('en')['tur.belirtilmemis']).toBe('Unspecified')
  })

  it('kart seri satırının kısa tekil tür adları iki dilde dolu, tek sözcük öbeği ve çoğul "Fanlar/Fans" değil (URN-403)', () => {
    for (const anahtar of TUR_TEKIL_EKTE) {
      expect(sozluk('tr')[anahtar].trim(), `tr ${anahtar}`).not.toBe('')
      expect(sozluk('en')[anahtar].trim(), `en ${anahtar}`).not.toBe('')
      expect(sozluk('tr')[anahtar], `tr ${anahtar}`).not.toMatch(/lar$|ler$/)
      expect(sozluk('en')[anahtar], `en ${anahtar}`).not.toMatch(/s$/)
    }
  })

  it('uygulama alanları karosunun tekil sayı anahtarı govdede kullanılır ve iki dilde doğru tekildir (EN: 1 series · 1 model)', () => {
    const kaynak = readFileSync(UA_GOVDE_YOLU, 'utf8')
    for (const anahtar of UA_EKTE) expect(kaynak.includes(`'${anahtar}'`), `uygulama-alanlari-govdesi ${anahtar}`).toBe(true)
    expect(sozluk('tr')['ua.n-model-n-seri-1']).toBe('1 seri · 1 model')
    expect(sozluk('en')['ua.n-model-n-seri-1']).toBe('1 series · 1 model')
  })

  it('DS kabuğunun eşleşme onayı anahtarları SiteShell.tsx içinde gerçekten kullanılır ve iki dilde dolu', () => {
    const kaynak = readFileSync(SITESHELL_YOLU, 'utf8')
    for (const anahtar of DS_SHELL_EKTE) {
      expect(kaynak.includes(`M('${anahtar}')`), `SiteShell ${anahtar}`).toBe(true)
      expect(sozluk('tr')[anahtar]?.trim(), `tr ${anahtar}`).toBeTruthy()
      expect(sozluk('en')[anahtar]?.trim(), `en ${anahtar}`).toBeTruthy()
    }
  })

  it('hesabım ek anahtarları components/hesap altında gerçekten kullanılır (öksüz yok), iki dilde dolu ve metinleri sabit', () => {
    const kaynaklar = readdirSync(HESAP_BILESEN_DIZINI)
      .filter((ad) => /\.tsx?$/.test(ad) && !/\.test\.tsx?$/.test(ad) && ad !== 'metin.ts')
      .map((ad) => readFileSync(path.join(HESAP_BILESEN_DIZINI, ad), 'utf8'))
    expect(kaynaklar.length).toBeGreaterThan(0)
    // Servis ve form doğrulaması anahtarı DEĞER olarak taşır (`m(sonuc.sozlukAnahtari)`): bileşende düz yazı olarak geçmeyebilir.
    const dinamik = new Set<string>([...Object.values(HESAP_HATA_ANAHTARLARI), ...Object.values(FORM_HATA_ANAHTARLARI)])
    for (const anahtar of HESAP_EKTE) {
      expect(dinamik.has(anahtar) || kaynaklar.some((kaynak) => kaynak.includes(`'${anahtar}'`)), `kullanılmıyor: ${anahtar}`).toBe(true)
      expect(sozluk('tr')[anahtar]?.trim(), `tr ${anahtar}`).toBeTruthy()
      expect(sozluk('en')[anahtar]?.trim(), `en ${anahtar}`).toBeTruthy()
    }
    // Kartın (STS-27) açıkça istediği iki alan hatası: ekranda görünen TR ve EN metin elle sabit.
    expect(sozluk('tr')['hesap.fatura.hata.ulke']).toBe('Ülke kodu iki büyük harften oluşmalı, örneğin TR.')
    expect(sozluk('en')['hesap.fatura.hata.ulke']).toBe('The country code must be two capital letters, for example TR.')
    expect(sozluk('tr')['hesap.fatura.hata.tur_ad']).toBe('Seçtiğiniz fatura türüne uygun ad bilgisini girin.')
    expect(sozluk('en')['hesap.fatura.hata.tur_ad']).toBe('Enter the name details that match the invoice type you selected.')
    // Güvenlik incelemesi #2970 (a, c): alan uzunluğu ve vergi no biçimi alan hatasıdır; T.C. kimlik no metni prototipin hazır anahtarıdır.
    expect(sozluk('tr')['hesap.form.uzun']).toBe('Bu alan çok uzun.')
    expect(sozluk('en')['hesap.form.uzun']).toBe('This field is too long.')
    expect(sozluk('tr')['hesap.fatura.hata.vkn']).toBe('Vergi no yalnız rakamdan oluşmalı: 10 hane (şahıs firmasında 11 hane).')
    expect(sozluk('en')['hesap.fatura.hata.vkn']).toBe('The tax number must be digits only: 10 digits (11 digits for a sole proprietorship).')
  })

  it('teklif onay ek anahtarları components/teklif-onay altında gerçekten kullanılır (öksüz yok), iki dilde dolu; SecimKaydi anahtarları DS listesinde (STS-52)', () => {
    const kaynaklar = readdirSync(TEKLIF_ONAY_DIZINI)
      .filter((ad) => /\.tsx?$/.test(ad) && !/\.test\.tsx?$/.test(ad) && ad !== 'metin.ts')
      .map((ad) => readFileSync(path.join(TEKLIF_ONAY_DIZINI, ad), 'utf8'))
    expect(kaynaklar.length).toBeGreaterThan(0)
    for (const anahtar of TEKLIF_ONAY_EKTE) {
      expect(kaynaklar.some((kaynak) => kaynak.includes(`'${anahtar}'`)), `kullanılmıyor: ${anahtar}`).toBe(true)
      expect(sozluk('tr')[anahtar]?.trim(), `tr ${anahtar}`).toBeTruthy()
      expect(sozluk('en')[anahtar]?.trim(), `en ${anahtar}`).toBeTruthy()
    }
    for (const anahtar of SECIM_EKTE) {
      expect((SECIM_KAYDI_ANAHTARLARI as readonly string[]).includes(anahtar), `SecimKaydi listesinde yok: ${anahtar}`).toBe(true)
      expect(sozluk('tr')[anahtar]?.trim(), `tr ${anahtar}`).toBeTruthy()
      expect(sozluk('en')[anahtar]?.trim(), `en ${anahtar}`).toBeTruthy()
    }
    expect(sozluk('tr')['teklifOnay.gonderim-kapali']).toBe('Gönderim henüz açık değil')
    expect(sozluk('en')['teklifOnay.gonderim-kapali']).toBe('Sending is not open yet')
    expect(sozluk('tr')['teklifOnay.kalem-1']).toBe('1 kalem')
    expect(sozluk('en')['teklifOnay.kalem-1']).toBe('1 item')
  })

  it('giriş ekranlarının ek anahtarları auth/ kaynağında gerçekten geçer (öksüz yok) ve iki dilde dolu (STS-57)', () => {
    const kaynaklar = readdirSync(AUTH_DIZINI, { recursive: true, encoding: 'utf8' })
      .filter((ad) => /\.tsx?$/.test(ad) && !/\.test\.tsx?$/.test(ad))
      .map((ad) => readFileSync(path.join(AUTH_DIZINI, ad), 'utf8'))
    expect(kaynaklar.length).toBeGreaterThan(0)
    for (const anahtar of AUTH_EKTE) {
      expect(kaynaklar.some((kaynak) => kaynak.includes(`'${anahtar}'`)), `kullanılmıyor: ${anahtar}`).toBe(true)
      expect(sozluk('tr')[anahtar]?.trim(), `tr ${anahtar}`).toBeTruthy()
      expect(sozluk('en')[anahtar]?.trim(), `en ${anahtar}`).toBeTruthy()
    }
    // Giriş hatasında TEK ortak ileti (hesap varlığı sızmaz): metin "hesap yok" ya da "kapalı" demez.
    expect(sozluk('tr')['gr.h-hatali']).toBe('E-posta ya da şifre hatalı.')
    expect(sozluk('en')['gr.h-hatali']).toBe('Email or password is incorrect.')
  })

  it('geri arama panelinin ek anahtarı geri-arama.tsx içinde gerçekten kullanılır ve iki dilde dolu', () => {
    const kaynak = readFileSync(GERI_ARAMA_YOLU, 'utf8')
    for (const anahtar of GERI_ARAMA_EKTE) {
      expect(kaynak.includes(`M('${anahtar}')`), `geri-arama ${anahtar}`).toBe(true)
      expect(sozluk('tr')[anahtar]?.trim(), `tr ${anahtar}`).toBeTruthy()
      expect(sozluk('en')[anahtar]?.trim(), `en ${anahtar}`).toBeTruthy()
    }
  })

  it('çerez bandının ek anahtarları cerez-bandi.tsx içinde gerçekten kullanılır ve iki dilde dolu', () => {
    const kaynak = readFileSync(CEREZ_BANDI_YOLU, 'utf8')
    for (const anahtar of CEREZ_EKTE) {
      expect(kaynak.includes(`m('${anahtar}')`), `cerez-bandi ${anahtar}`).toBe(true)
      expect(sozluk('tr')[anahtar]?.trim(), `tr ${anahtar}`).toBeTruthy()
      expect(sozluk('en')[anahtar]?.trim(), `en ${anahtar}`).toBeTruthy()
    }
  })

  it('kabuğun yedi anahtarının her biri iki dilde sözlükte dolu ve anahtarın kendisi değil', () => {
    for (const dil of ['tr', 'en'] as const) {
      const sozlugu = sozluk(dil)
      for (const anahtar of KABUK_SOZLUKTE) {
        const deger = sozlugu[anahtar]
        expect(typeof deger, `${dil} ${anahtar}`).toBe('string')
        expect(deger.trim(), `${dil} ${anahtar}`).not.toBe('')
        expect(deger, `${dil} ${anahtar}: anahtarın kendisi görünür`).not.toBe(anahtar)
      }
    }
  })

  it('kabuk değerleri sabit: ekranda görünen TR ve EN metinler', () => {
    const k = KABUK_ANAHTARLARI
    expect(sozluk('tr')[k.icerigeAtla]).toBe('İçeriğe geç')
    expect(sozluk('tr')[k.menu]).toBe('Menü')
    expect(sozluk('tr')[k.vitrinGezinme]).toBe('Ana gezinme')
    expect(sozluk('tr')[k.dilSecici]).toBe('Dil')
    expect(sozluk('tr')[k.panelGezinme]).toBe('Panel menüsü')
    expect(sozluk('tr')[k.panelKirinti]).toBe('Konum')
    expect(sozluk('tr')[k.panelAraclar]).toBe('Araçlar')
    expect(sozluk('en')[k.icerigeAtla]).toBe('Skip to content')
    expect(sozluk('en')[k.menu]).toBe('Menu')
    expect(sozluk('en')[k.vitrinGezinme]).toBe('Main navigation')
    expect(sozluk('en')[k.dilSecici]).toBe('Language')
    expect(sozluk('en')[k.panelGezinme]).toBe('Panel menu')
    expect(sozluk('en')[k.panelKirinti]).toBe('Breadcrumb')
    expect(sozluk('en')[k.panelAraclar]).toBe('Tools')
  })

  it('sozluk() birleşimi: üretilmiş anahtarlar bozulmadan durur (düzeltme katmanı hariç), ek anahtarlar eklenir, sayı toplamdır', () => {
    // Düzeltme katmanı (sozluk/duzeltme.ts, INV-YENI-SITE-SOZLUK-4) üretilmiş değeri bilerek ezer ve prototipte olmayan
    // anahtar ekleyebilir; o anahtarların değerini duzeltme.test.ts ölçer, burada yalnız sayıya girerler.
    const duzeltilen = new Set(Object.keys(DUZELTMELER))
    const katmaninEkledigi = Object.values(DUZELTMELER).filter((d) => d.kaynak === null).length
    for (const dil of ['tr', 'en'] as const) {
      const uretilmis: Harita = dil === 'tr' ? tr : en
      const ek: Harita = dil === 'tr' ? trEk : enEk
      const birlesim: Harita = sozluk(dil)
      expect(Object.keys(birlesim).length, dil).toBe(Object.keys(uretilmis).length + Object.keys(ek).length + katmaninEkledigi)
      for (const [anahtar, deger] of Object.entries(uretilmis)) {
        if (!duzeltilen.has(anahtar)) expect(birlesim[anahtar], `${dil} ${anahtar}`).toBe(deger)
      }
      for (const [anahtar, deger] of Object.entries(ek)) expect(birlesim[anahtar], `${dil} ${anahtar}`).toBe(deger)
    }
  })

  it('teklif iste gönderim anahtarları form ve sayfa kaynağında gerçekten geçer (öksüz yok) ve iki dilde dolu', () => {
    const dosyalar = (dizin: string): string[] =>
      readdirSync(dizin, { recursive: true, encoding: 'utf8' })
        .filter((ad) => /\.tsx?$/.test(ad) && !/\.test\.tsx?$/.test(ad))
        .map((ad) => readFileSync(path.join(dizin, ad), 'utf8'))
    const kaynaklar = [...dosyalar(TEKLIF_FORM_DIZINI), ...dosyalar(TEKLIF_SAYFA_DIZINI)]
    expect(kaynaklar.length).toBeGreaterThan(0)
    for (const anahtar of TEKLIF_EKTE) {
      expect(kaynaklar.some((kaynak) => kaynak.includes(`'${anahtar}'`)), `kullanılmıyor: ${anahtar}`).toBe(true)
      expect(sozluk('tr')[anahtar]?.trim(), `tr ${anahtar}`).toBeTruthy()
      expect(sozluk('en')[anahtar]?.trim(), `en ${anahtar}`).toBeTruthy()
    }
  })
})
