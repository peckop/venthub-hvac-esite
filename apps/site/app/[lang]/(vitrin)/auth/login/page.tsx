import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sozluk } from '@/i18n'
import { dilMi } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import { girisEylemi, googleEylemi } from '../_eylem-baglama'
import { googleAcikMi } from '../_oturum-isaretleri'
import { authMetni, MARKA_LOGOSU, sonrakiDeger } from '../_bilesen/auth-metin'
import { IkiSutunKabugu } from '../_bilesen/auth-parcalar'
import { GirisFormu, GoogleDugmesi } from '../_bilesen/giris-formlari'
import '../auth.css'

/**
 * Giriş (STS-57; şartname GS-1..GS-19, bölüm A). `/tr/auth/login`, `/en/auth/login` (iki dilde aynı klasör adı, iç yazım yok).
 * v1: tek adım (e-posta + şifre). Çalışan kodu ve hesap seçimi (GS-20..30) YOK (K2, K3); "Bayi başvurusu" çizilmez (bayi kapısı kapalı).
 * Sol sütun adımları (OPS kararı 23 Aralık, STS-64): prototipteki başlık ve açıklamalarla yalnız 1. adım ("E-posta ve Şifre Girişi", etkin) ve
 * "Çalışma Ekranına Geçiş"; kod ve hesap seçimi adımları v1'de çizilmez.
 * Google düğmesi yalnız `googleAcikMi()` true iken çizilir. Kişiye özel ve oturumlu olabilir: her istekte çizilir (`force-dynamic`),
 * noindex, `HTML_OZEL_KAYNAKLARI` kapsamında. `next` ve `?hata=bag` sorgusu: sayfa yalnız aldığını taşır (`next` gizli alana; `hata` yalnız
 * `bag` değerinde ileti açar, ham değer yazılmaz); `next` doğrulaması eylemin işidir.
 */
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params
  if (!dilMi(lang)) return {}
  return { title: sozluk(lang)['gr.baslik'], robots: { index: false, follow: false } }
}

export default async function GirisRotasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams?: Promise<{ next?: string | string[]; hata?: string | string[] }>
}) {
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = (await searchParams) ?? {}
  const m = authMetni(lang)
  const next = sonrakiDeger(sorgu.next)
  const baglantiHatasi = sonrakiDeger(sorgu.hata) === 'bag'
  return (
    <IkiSutunKabugu
      m={m}
      logoSrc={MARKA_LOGOSU}
      adimlar={[
        { baslik: m['gr.a1-b'], aciklama: m['gr.a1-a'] },
        { baslik: m['gr.a2-b'], aciklama: m['gr.a2-a'] },
        { baslik: m['gr.a3-b'], aciklama: m['gr.a3-a'] },
        { baslik: m['gr.a4-b'], aciklama: m['gr.a4-a'] },
      ]}
      aktif={0}
      kirinti={[{ ad: m['tx.e_anasayfa'], href: `/${lang}` }, { ad: m['gr.baslik'] }]}
      etiket={m['gr.baslik']}
    >
      <GirisFormu
        m={m}
        eylem={girisEylemi}
        next={next}
        baglantiHatasi={baglantiHatasi}
        google={googleAcikMi() ? <GoogleDugmesi m={m} eylem={googleEylemi} next={next} /> : null}
        adresler={{ uye: rotaAdresi('sabit', 'kayit', lang), unuttum: rotaAdresi('sabit', 'sifremi-unuttum', lang) }}
      />
    </IkiSutunKabugu>
  )
}
