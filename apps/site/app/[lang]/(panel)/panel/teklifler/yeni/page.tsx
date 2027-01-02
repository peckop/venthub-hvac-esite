import Link from 'next/link'
import { notFound } from 'next/navigation'

import { panelSimgeleri } from '@/components/kabuk/panel-simge'
import { YeniTeklif } from '@/components/panel/teklifler/yeni-teklif'
import { dilMi } from '@/lib/dil'
import { PANEL_KOKU, sayfaAdresi, tabanAdresi } from '@/lib/panel/adres'
import { taslakOku, type TaslakOkuKodu } from '@/lib/panel/teklifler/taslak-oku'
import { yeniTeklifMetniDilden } from '@/lib/panel/teklifler/yeni-metin'
import { yeniTeklifVerisiOku } from '@/lib/panel/teklifler/yeni-veri'
import { kiraciKimligiBelirtecten } from '@/lib/panel/urunler/kiraci'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { dogrulanmisKimlik } from '@/lib/yetki/oturum'

import { teklifCariOlustur, teklifTaslakAc, teklifTaslakGuncelle, teklifTaslakSurumu, teklifUrunAra, teklifYerleri, teklifYetkiliEkle, teklifYetkilileri } from '../eylemler'

export const dynamic = 'force-dynamic'

const ilk = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

const ACMA_HATASI: Readonly<Record<TaslakOkuKodu, string>> = {
  yetkisiz: 'yen.ac-yetkisiz',
  dogrulama: 'yen.ac-bulunamadi',
  bulunamadi: 'yen.ac-bulunamadi',
  'taslak-degil': 'yen.ac-taslak-degil',
  okunamadi: 'yen.ac-okunamadi',
  ag: 'yen.ac-okunamadi',
}

/**
 * Panel › Satış › Teklifler › Yeni teklif belge ekranı (STS-169 parça A; şartname STS-130 TB-1..TB-8). Kapı ilk satırda (page.test.tsx ölçer). Sayfa açılışta YALNIZ okur
 * (cari, proje, kur, sorumlu adayları, çağıranın yetkisi: `yeniTeklifVerisiOku`, RLS ve belirteçten kiracı); yazma ve bağlı okumalar (yetkili, yer, ürün arama, taslak açma) sunucu eylemleridir
 * (kapı ve yetki orada ve işlevin içinde). Taslak numarasızdır ve müşteriye ileti GİTMEZ. Ölçüm yolu: `(panel-olcum)/panel-olcum/teklifler/yeni` aynı bileşeni örnek veriyle çizer.
 * `?id=<teklif>` (STS-178; prototip `teklif-mantik.js`): kayıtlı elle açılmış taslağı dolu açar (`taslakOku`: salt okuma, RLS, kiracı belirteçten). Kimlik geçersiz/yabancı/taslak değil ya da
 * okunamazsa boş form ÇİZİLMEZ (ikinci Kaydet kopya taslak üretirdi): açık bir durum iletisi ve listeye dönüş bağlantısı gösterilir.
 */
export default async function YeniTeklifSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const metin = yeniTeklifMetniDilden(lang)
  const supabase = await supabaseSunucuIstemcisi()
  const kimlik = await dogrulanmisKimlik(supabase)
  const liste = `${tabanAdresi(PANEL_KOKU, lang)}/teklifler`
  const kimlikParametresi = ilk((await searchParams)?.id)
  const acma = kimlikParametresi === undefined ? null : await taslakOku(supabase, kimlik === null ? null : kiraciKimligiBelirtecten(kimlik.app_metadata), kimlikParametresi)
  if (acma !== null && !acma.ok) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-24)' }}>
        <p role="alert" style={{ margin: 0 }}>
          {metin[ACMA_HATASI[acma.kod]]}
        </p>
        <Link href={liste}>{metin['yen.listeye-don']}</Link>
      </div>
    )
  }
  const veri = await yeniTeklifVerisiOku(supabase, kimlik)
  return <YeniTeklif metin={metin} veri={veri} {...(acma === null ? {} : { acilis: acma.taslak })} eylemler={{ urunAra: teklifUrunAra, taslakAc: teklifTaslakAc, taslakGuncelle: teklifTaslakGuncelle, taslakSurumu: teklifTaslakSurumu, cariOlustur: teklifCariOlustur, yetkiliEkle: teklifYetkiliEkle, yetkilileri: teklifYetkilileri, yerleri: teklifYerleri }} listeAdresi={liste} cariAdresi={sayfaAdresi(lang, 'cariler')} simgeler={panelSimgeleri()} yerel={lang === 'tr' ? 'tr-TR' : 'en-US'} />
}
