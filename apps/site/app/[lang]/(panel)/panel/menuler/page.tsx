import { notFound } from 'next/navigation'

import { bantAdresleriDilden } from '@/components/kabuk/dilden-metin'
import { Button } from '@/components/ds/button/Button'
import { MenuOgeleri, menuMetniDoldur } from '@/components/panel/menuler/menu-ogeleri'
import { dilMi } from '@/lib/dil'
import { panelAdresi } from '@/lib/panel/adres'
import { MENU_YERLERI, menuOgeleri, menuSiniri, menuYeriOku } from '@/lib/panel/menuler/okuma'
import { panelKapisi } from '@/lib/yetki'
import { menuMetniDilden } from './metin-dilden'

export const dynamic = 'force-dynamic'

/**
 * Panel › Mağaza › Menüler (URN-385; şartname sartname-panelmenu MN-1..MN-12, MM-7): SALT OKUNUR. Kapı ilk satırda (page.test.tsx ölçer).
 * Canlıda menü kayıt tablosu yok (25 Aralık ölçümü): öğeler sitenin bugün çizdiği menü tanımıdır (`components/kabuk/bant-menu.ts`), veri tabanına istek
 * atılmaz, yazma yok. Bu yüzden "Henüz kaydedilmiş menü yok; sitede varsayılan bağlantılar görünüyor." bilgisi HER ZAMAN görünür; Kaydet, Vazgeç, sıralama,
 * alt öğe, kaldırma, Öğe ekle ve Varsayılana dön çizilir ama "Henüz açık değil" kalır. Yer seçimi adresteki `?yer=ust|alt` ile sunucuda yapılır
 * (geçersiz değer üst menüye düşer); yetkisiz uyarısı (MN-2) yoktur çünkü yazma yoktur.
 */
export default async function MenulerSayfasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const yer = menuYeriOku((await searchParams)?.yer)
  const { M, adTr, adEn } = menuMetniDilden(lang)
  const HAD = M['pu.henuz-acik-degil'] ?? ''
  const ogeler = menuOgeleri(yer, M, bantAdresleriDilden(lang))
  const sayac = menuMetniDoldur(M['mn.sayac'] ?? '', { n: ogeler.length, max: menuSiniri(yer) })
  const yerAdi: Readonly<Record<(typeof MENU_YERLERI)[number], string | undefined>> = { ust: M['mn.ust'], alt: M['mn.alt'] }
  const yerNotu = yer === 'ust' ? M['mn.ust-not'] : M['mn.alt-not']
  const kayitYok = M['mn.varsayilanda'] ?? ''
  const kok = panelAdresi(lang, 'menuler')

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{M['pn.menuler']}</h1>
          <p style={{ margin: 0 }}>{M['mn.alt-baslik']}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {M['ma.kaydet']}
          </Button>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {M['tm.vazgec']}
          </Button>
        </div>
      </header>
      <nav aria-label={M['mn.yer']} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
        {MENU_YERLERI.map((y) => (
          <a
            key={y}
            href={`${kok}?yer=${y}`}
            data-yer={y}
            aria-current={y === yer ? 'page' : undefined}
            style={{ fontWeight: y === yer ? 700 : 500, padding: 'var(--bosluk-8) var(--bosluk-12)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-dugme)' }}
          >
            {yerAdi[y]}
          </a>
        ))}
      </nav>
      {yerNotu === undefined || yerNotu === '' ? null : <p data-yer-notu="">{yerNotu}</p>}
      {kayitYok === '' ? null : <p data-menu-kayit-yok="">{kayitYok}</p>}
      {ogeler.length === 0 ? (
        <p data-menu-bos="">{M['mn.bos']}</p>
      ) : (
        <MenuOgeleri
          ogeler={ogeler}
          adTr={adTr}
          adEn={adEn}
          metin={{
            ogeNo: M['mn.oge-no'] ?? '',
            altNo: M['mn.alt-no'] ?? '',
            yukari: M['kt.yukari'] ?? '',
            asagi: M['kt.asagi'] ?? '',
            altEkle: M['mn.alt-ekle'] ?? '',
            kaldir: M['kt.kaldir'] ?? '',
            adTr: M['mn.ad-tr'] ?? '',
            adEn: M['mn.ad-en'] ?? '',
            adVarsayilan: M['mn.ad-varsayilan'] ?? '',
            hedefTur: M['mn.hedef-tur'] ?? '',
            hedefTurSite: M['mn.t-site'] ?? '',
            hedef: M['mn.hedef'] ?? '',
            acikDegil: HAD,
            liste: yerAdi[yer] ?? '',
          }}
        />
      )}
      <footer style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
        <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
          {M['mn.ekle']}
        </Button>
        <span data-sayac="">{sayac}</span>
        <span style={{ marginInlineStart: 'auto' }}>
          <Button tur="sade" disabled aria-disabled="true" title={HAD}>
            {M['mn.sifirla']}
          </Button>
        </span>
      </footer>
    </main>
  )
}
