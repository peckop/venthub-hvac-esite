/// <reference types="next/image-types/global" />
import { notFound } from 'next/navigation'
import type { AcilisEkraniProps } from '@/components/ds/acilis/AcilisEkrani'
import { sozluk, type SozlukAnahtari } from '@/i18n'
import { dilMi, type Dil, dilParams } from '@/lib/dil'
import { menuGruplariYukle } from '@/lib/katalog/menu'
import { sosyalYukle } from '@/lib/katalog/sosyal'
import { rotaAdresi } from '@/lib/rota'
import { oturumCerezAnahtari } from '@/lib/yetki/oturum-cerezi'
import { BANT_ANAHTARLARI, type BantAyari, type BantKimligi } from './bant-menu'
import aramaSayfaTetikleri from '@/lib/katalog/sayfa/arama-sayfa-tetikleri.json'
import { BANT_SIMGELERI } from './bant-simge'
import isaretDosyasi from './varlik/venthub-isaret-lacivert.svg'
import kilitKoyuDosyasi from './varlik/venthub-kilit-yatay-tamrenk-koyu.svg'
import kilitDosyasi from './varlik/venthub-kilit-yatay-tamrenk.svg'
import { CEREZ_ANAHTARLARI } from './cerez-kayit'
import { grupSimgeleriEkle } from './grup-simge'
import { KABUK_ANAHTARLARI, PANEL_MODUL_ANAHTARLARI, type KabukAnahtari, type KabukMetni } from './metin'

/** Öneri panelinin "Sayfalar" grubu: satır adı tetik dosyasındaki sözlük anahtarıdır (sunucuda eklenir; istemci modülü JSON içe almaz). */
const ARAMA_SAYFA_ANAHTARLARI: readonly string[] = aramaSayfaTetikleri.sayfalar.map((s) => s.anahtar)


/**
 * Rota düzenleri ile kabuk arasındaki sözlük köprüsü (ALT-261 Dalga 0, TSR-104). SUNUCU tarafıdır.
 *
 * Kabuk `metin` prop'unu kendisi dilden üretmez (kabuk dilsizdir, `metin.ts` başı); düzen dili doğrular, bu modülden
 * kabuğun anahtarlarını alır ve `metin={...}` olarak verir. Tam sözlük (~1 MB, iki dil) kabuğa ve istemci paketine
 * taşınmaz: dönen nesne yalnız `KABUK_ANAHTARLARI` değerlerini (yedi dizgi) taşır; etkileşimli uç (`menu-dugmesi.tsx`)
 * zaten yalnız tek bir erişilebilir ad dizgisi alır. Bu modül istemci bileşeninden içe alınmaz.
 */

/** Dilin kabuk metni: yalnız kabuğun anahtarları, hepsi dolu. Anahtar kümesi sözlükte yoksa derleme ve test kırmızıdır. */
export function kabukMetniDilden(dil: Dil): KabukMetni {
  const kaynak = sozluk(dil)
  const metin: Partial<Record<KabukAnahtari, string>> = {}
  for (const anahtar of Object.values(KABUK_ANAHTARLARI)) metin[anahtar] = kaynak[anahtar]
  return metin
}

function parcaSozluk(dil: Dil, anahtarlar: readonly string[]): Record<string, string> {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  return Object.fromEntries(anahtarlar.map((anahtar) => [anahtar, kaynak[anahtar] ?? anahtar]))
}

/**
 * Vitrin bandının metni (`bant.metin`): yalnız `BANT_ANAHTARLARI` (yüzden az dizgi), tam sözlük değil (kural 4). Eksik
 * anahtar anahtarın kendisi olur; her anahtarın iki dilde dolu olduğunu `bant.test.tsx` ölçer.
 */
export function bantMetniDilden(dil: Dil): Record<string, string> {
  return parcaSozluk(dil, [...BANT_ANAHTARLARI, ...ARAMA_SAYFA_ANAHTARLARI])
}

/** Çerez bandının metni: yalnız `CEREZ_ANAHTARLARI`. */
export function cerezMetniDilden(dil: Dil): Record<string, string> {
  return parcaSozluk(dil, CEREZ_ANAHTARLARI)
}

/**
 * Açılış animasyonu (`AcilisEkrani`): "Geç" ve SVG'deki beş ürün grubu adı. AN-17 (TSR-176): prototipte SVG'nin kendi yazısı kalır ("Fan", "Isı Geri
 * Kazanım", "Hava Şartlandırma", "Hava Perdesi"); yalnız kontrol grubunun adı katalogdan gelir (karar 409: "Elektrik Aksesuarları"). TR bu yüzden
 * yalnız `kontrolAdi` verilirse onu yazar. SVG yazısı Türkçedir: EN açılışta Türkçe kalıntı çıkmasın diye EN beş adı sözlükten alır.
 */
export function acilisMetniDilden(dil: Dil, kontrolAdi?: string): AcilisEkraniProps {
  const s = sozluk(dil)
  if (dil === 'tr') return { gec: s['t.gec'], etiketler: kontrolAdi === undefined || kontrolAdi === '' ? {} : { kontrol: kontrolAdi } }
  return {
    gec: s['t.gec'],
    etiketler: {
      fan: s['kat.fanlar.kisa'],
      igk: s['kat.igk.kisa'],
      kontrol: kontrolAdi === undefined || kontrolAdi === '' ? s['kat.kontrol.kisa'] : kontrolAdi,
      sart: s['kat.sartlandirma.kisa'],
      perde: s['kat.perde.kisa'],
    },
  }
}

/**
 * Bandın adresleri rota tablosundan (kural 7: elle adres yazılmaz; `lib/dil-oneki` dil öneki düzeniyle aynı). Tabloda
 * karşılığı olmayan kimlik (`nasil-teklif`) eklenmez, çizilmez. Ana sayfa yalnız dil önekidir. SSS ayrı sayfa değildir:
 * destek sayfasının `#sss` bölümüdür (tohum notu).
 */
export function bantAdresleriDilden(dil: Dil): Partial<Record<BantKimligi, string>> {
  const destek = rotaAdresi('sabit', 'destek', dil)
  const adaylar: Partial<Record<BantKimligi, string | null>> = {
    // Sonuç sayfası URN-203'te (Ürün); kutu prototipteki gibi görünür, Enter oraya gider.
    arama: rotaAdresi('sabit', 'arama', dil),
    anasayfa: `/${dil}`,
    urunler: rotaAdresi('kok', 'urunler', dil),
    'uygulama-alanlari': rotaAdresi('kok', 'uygulama-alanlari', dil),
    markalar: rotaAdresi('kok', 'markalar', dil),
    'bilgi-merkezi': rotaAdresi('kok', 'bilgi-merkezi', dil),
    hesapla: rotaAdresi('sabit', 'hesapla', dil),
    'hesapla-fan': rotaAdresi('sabit', 'hesapla-fan', dil),
    belgeler: rotaAdresi('sabit', 'belgeler', dil),
    soru: destek,
    // DS-46: çapa dile göre (TR #sss, EN #faq; destek.tsx bölüm kimliği ve adres şemasıyla aynı: /en/faq → /en/support#faq).
    sss: destek === null ? null : `${destek}#${dil === 'en' ? 'faq' : 'sss'}`,
    hakkimizda: rotaAdresi('sabit', 'hakkimizda', dil),
    iletisim: rotaAdresi('sabit', 'iletisim', dil),
    kvkk: rotaAdresi('sabit', 'yasal-kvkk', dil),
    gizlilik: rotaAdresi('sabit', 'yasal-gizlilik', dil),
    cerez: rotaAdresi('sabit', 'yasal-cerez', dil),
    kullanim: rotaAdresi('sabit', 'yasal-kullanim', dil),
    hesap: rotaAdresi('sabit', 'hesap', dil),
    teklif: rotaAdresi('sabit', 'teklif-iste', dil),
    karsilastir: rotaAdresi('sabit', 'karsilastir', dil),
    'site-haritasi': rotaAdresi('sabit', 'site-haritasi', dil),
  }
  return Object.fromEntries(Object.entries(adaylar).filter(([, adres]) => adres !== null)) as Partial<Record<BantKimligi, string>>
}

/** Panel modül menüsünün (`ModuleShell`) metni. Anahtarlar sözlükte yoksa derleme kırmızıdır. */
export function modulMetniDilden(dil: Dil): Record<string, string> {
  const anahtarlar: readonly SozlukAnahtari[] = PANEL_MODUL_ANAHTARLARI
  const metin = parcaSozluk(dil, anahtarlar)
  // `ModuleShell` açılır listenin örtü düğmesine `pn.kapat` yazar; prototip sözlüğünde yok, aynı metin `t.kapat`'tır.
  metin['pn.kapat'] = sozluk(dil)['t.kapat']
  return metin
}

/* Marka dosyaları (vitrin yapıtından, Design K23: elle çizilmez). Next içe aktarımı {src}, vitest düz adres verir. */
const dosyaAdresi = (dosya: unknown): string => (typeof dosya === 'string' ? dosya : (dosya as { src: string }).src)
const logoIsaret = dosyaAdresi(isaretDosyasi)
const logoAcik = dosyaAdresi(kilitDosyasi)
const logoKoyu = dosyaAdresi(kilitKoyuDosyasi)

/**
 * İletişim kanalları. Numara tek kaynaktan gelir (ortam değişkeni, eski siteyle aynı kural: en az 10 rakam). Veri yoksa
 * WhatsApp hiç çizilmez. Telefon ve e-posta için henüz kaynak yok; uydurma numara yazılmaz.
 */
function iletisimKanallari(): BantAyari['iletisim'] {
  const whatsapp = (process.env.NEXT_PUBLIC_SHOP_WHATSAPP ?? '').replace(/\D/g, '')
  return whatsapp.length >= 10 ? { whatsapp } : undefined
}

/** Duyuru şeridinin "Nasıl çalışır" bağlantısı: prototipte Destek sayfasına gider; adres rota tablosundan. */
function duyuruBagi(dil: Dil, metin: Record<string, string>): { bag?: { ad: string; href: string } } {
  const href = rotaAdresi('sabit', 'destek', dil)
  const ad = metin['ds.duyuru-teklif-bag']
  return href === null || ad === undefined ? {} : { bag: { ad, href } }
}

/** Vitrin düzeninin bant ayarı: metin, adresler ve çerez tercihi tetikleyicisi. */
export function bantAyariDilden(dil: Dil): BantAyari {
  const metin = bantMetniDilden(dil)
  const oturumAnahtari = oturumCerezAnahtari(process.env.NEXT_PUBLIC_SUPABASE_URL)
  // Duyuru sözü prototiple aynı (teklif kipi); "Nasıl çalışır" Destek sayfasına gider (URN-241).
  return { dil: dil === 'en' ? 'EN' : 'TR', metin, duyuru: { metin: metin['ds.duyuru-teklif']!, ...duyuruBagi(dil, metin) }, adresler: bantAdresleriDilden(dil), cerezTercihi: true, ...(oturumAnahtari === null ? {} : { oturumAnahtari }), iletisim: iletisimKanallari(), simgeler: BANT_SIMGELERI, logoIsaret, logoAcik, logoKoyu }
}

async function dilParametreden(params: Promise<{ lang: string }>): Promise<Dil> {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  return lang
}

/**
 * Rota düzeni için: `params`'tan `lang`ı alır, `dilMi` ile doğrular (geçersizse 404, kökteki düzenle aynı karar; Next iç
 * içe düzenleri paralel çizdiği için her düzen kendi doğrulamasını yapar) ve kabuk metnini döner.
 */
export async function kabukMetniParametreden(params: Promise<{ lang: string }>): Promise<KabukMetni> {
  return kabukMetniDilden(await dilParametreden(params))
}

/**
 * Vitrin düzeninin tüm kabuk verisi (kabuk metni, bant, çerez bandı); dil bir kez doğrulanır. Ürün grupları
 * `menuGruplariYukle`den gelir (TSR-144): okuma hatasında FIRLATIR (URN-254: sayfa menüsüz önbelleğe girmesin); ortam kurulu değilken `[]` verir ve menü "Ürünler" düz bağlantısı olur.
 */
export async function vitrinAyariParametreden(params: Promise<{ lang: string }>) {
  const dil = await dilParametreden(params)
  const temel = bantAyariDilden(dil)
  // URN-200: sosyal hesap bağlantıları (`vitrin_ayari.sosyal`); kayıt yoksa `[]` ve alt bilgi hiçbir şey çizmez. Okuma düşerse fırlatır (menüyle aynı kural).
  const bant: BantAyari = { ...temel, urunGruplari: grupSimgeleriEkle(await menuGruplariYukle(dil)), sosyal: await sosyalYukle() }
  return {
    metin: kabukMetniDilden(dil),
    bant,
    cerez: { metin: cerezMetniDilden(dil), politikaHref: bant.adresler?.cerez },
  }
}
