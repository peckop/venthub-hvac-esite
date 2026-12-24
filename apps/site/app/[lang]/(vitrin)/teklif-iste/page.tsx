/// <reference types="next/image-types/global" />
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sozluk } from '@/i18n'
import { DILLER, dilMi, type Dil, dilParams } from '@/lib/dil'
import { satisKipiYukle } from '@/lib/kip/satis-kipi'
import { alanSimgesi } from '@/components/ds/varlik/alan-simge'
import { rotaAdresi } from '@/lib/rota'
import { TEKLIF_FORMU_ANAHTARLARI } from '@/lib/teklif/form/anahtarlar'
import { SEKTORLER } from '@/lib/teklif/form/veri'
import { TALEP_GONDERIMI_ACIK } from '@/lib/teklif/gonderim'
import projeDosyasi from '../_gorsel/venthub-ui-proje-22.svg'
import teklifDosyasi from '../_gorsel/venthub-ui-teklif-listesi-22.svg'
import { SAYFA_ICI_SINIFI, SAYFA_KABI_SINIFI, SAYFA_KABI_STILI } from '../[bolum]/_bilesen/liste-bolumleri'
import { TeklifFormu } from './_bilesen/teklif-formu'
import './teklif-iste.css'

/**
 * Teklif iste (STS-45): `/tr/teklif-iste`, `/en/request-quote` (EN adres içeride bu klasöre yazılır, `lib/rota/ic-yazim.ts`).
 * Şartname TK-1..44 (prototip `templates/teklif-formu/TeklifFormu.dc.html`). Sayfa kişiye özel veri taşımaz; her istekte aynıdır
 * (statik): sözlük metni ve adresler burada çözülüp düz metin olarak forma geçer (INV-YENI-SITE-SOZLUK-3). Form durumu, liste ve
 * taslak tarayıcıdadır. Arama motoruna girmez (rota tablosu `noindex: true`). Cetvel: rendering-cache-standard.md §1.
 *
 * GÖNDERİM: kapalı (`gonderimAcik={false}`, `TALEP_GONDERIMI_ACIK`). Yeni uç `satis-talep-guest` (STS-46) şartnamedeki alanları ve kalemsiz
 * (B yolu) talebi taşır; istemci ayağı bağlıdır (`lib/teklif/misafir-talep.ts`, STS-79) ama kapı kapalıyken form çizilir, doğrulanır ve
 * taslak saklar; geçerli gönder basışı HİÇ ağ çağrısı yapmaz, talebi GÖNDERMEZ ve bunu açıkça söyler. Dosya ekleme uca bağlı değildir.
 */
export const revalidate = 86400

type Ozellikler = { params: Promise<{ lang: string }> }

/** Next içe aktarımı `{src}`, vitest düz adres verir. */
const dosyaAdresi = (dosya: unknown): string => (typeof dosya === 'string' ? dosya : (dosya as { src: string }).src)

/** Sektör kodu → 24 px alan simgesi (TK-43; prototipte `alanSimge(SKS[anahtar] || 'genel-bina', 24)`). */
const SEKTOR_SIMGELERI: Readonly<Record<string, string | null>> = Object.fromEntries(
  SEKTORLER.map((s) => [s.id, alanSimgesi(s.alanKimligi)]),
)

function adresler(dil: Dil): Pick<NonNullable<Metadata['alternates']>, 'canonical' | 'languages'> {
  const languages: Record<string, string> = {}
  for (const d of DILLER) {
    const adres = rotaAdresi('sabit', 'teklif-iste', d)
    if (adres !== null) languages[d] = adres
  }
  return { canonical: languages[dil], languages }
}

export async function generateMetadata({ params }: Ozellikler): Promise<Metadata> {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) return {}
  return { title: sozluk(lang)['tx.e_teklifTalebi'], robots: { index: false, follow: false }, alternates: adresler(lang) }
}

/** Forma geçen metin: liste anahtarları ve (varsa) sayfaya özel `teklifIste.*` gönderim metinleri. */
function formMetni(dil: Dil): Record<string, string> {
  const s: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of TEKLIF_FORMU_ANAHTARLARI) metin[anahtar] = s[anahtar] ?? ''
  for (const anahtar of Object.keys(s)) if (anahtar.startsWith('teklifIste.')) metin[anahtar] = s[anahtar] ?? ''
  return metin
}

export default async function TeklifIsteRotasi({ params }: Ozellikler) {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  // Kip TEK okuma noktasından (etiketli kalıcı önbellek; hata ve belirsizlikte teklif). Sıklık seçimi yalnız satış kipinde çizilir (prototip `{{ satis }}`).
  const kip = await satisKipiYukle()
  return (
    <main id="icerik" data-tur="teklif-iste" className={SAYFA_KABI_SINIFI} style={SAYFA_KABI_STILI}>
      <div className={SAYFA_ICI_SINIFI} style={{ gap: 'var(--bosluk-26)', color: 'hsl(var(--text-strong))' }}>
        <TeklifFormu
          dil={lang === 'en' ? 'EN' : 'TR'}
          metin={formMetni(lang)}
          adresler={{ urunler: rotaAdresi('kok', 'urunler', lang), secici: rotaAdresi('sabit', 'hesapla', lang), kvkk: rotaAdresi('sabit', 'yasal-kvkk', lang), anasayfa: `/${lang}`, hesapOlustur: rotaAdresi('sabit', 'kayit', lang) }}
          yolSimgeleri={{ a: dosyaAdresi(teklifDosyasi), b: dosyaAdresi(projeDosyasi) }}
          sektorSimgeleri={SEKTOR_SIMGELERI}
          gonderimAcik={TALEP_GONDERIMI_ACIK}
          kip={kip.acik ? 'satis' : 'teklif'}
        />
      </div>
    </main>
  )
}
