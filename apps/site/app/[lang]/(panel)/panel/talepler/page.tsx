import { notFound } from 'next/navigation'
import { Button } from '@/components/ds/button/Button'
import { TaleplerListe } from '@/components/satis-talep/talepler-liste'
import { dilMi } from '@/lib/dil'
import { talepKaydi } from '@/lib/satis-talep/liste'
import { imhaUyarisiOku, talepleriOku } from '@/lib/satis-talep/okuma'
import type { ImhaUyarisi } from '@/lib/satis-talep/tipler'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { talepMetniDilden } from './metin-dilden'

export const dynamic = 'force-dynamic'

const UYARI_ANAHTARLARI: Record<Exclude<ImhaUyarisi, 'tamam'>, string> = {
  'hic-kosmadi': 'talep.imha.hic-kosmadi',
  gecikti: 'talep.imha.gecikti',
  olculemedi: 'talep.imha.olculemedi',
}

/**
 * Panel › Müşteri talepleri (STS-47): SALT OKUNUR. Kapı ilk satırda (kaynak-kapisi.test.ts). Veri yalnız oturumlu sunucu
 * istemcisiyle okunur (RLS), service_role yok, dışa aktarma yok, kişisel veri log'a yazılmaz.
 * "Kayıt yok" ile "okunamadı" ayrı durumdur: okuma hatası boş liste gibi gösterilmez. İmha uyarısı listenin üstünde tek satırdır;
 * `tamam` iken hiçbir şey çizilmez. Süzgeç, arama, sıralama ve çekmece istemci bileşenindedir.
 */
export default async function TaleplerSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  const [talepler, uyari] = await Promise.all([talepleriOku(supabase), imhaUyarisiOku(supabase, new Date())])
  const metin = talepMetniDilden(lang)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{metin['pn.talepler']}</h1>
          <p style={{ margin: 0 }}>{metin['tl.alt']}</p>
        </div>
        <Button tur="cerceveli" disabled aria-disabled="true" title={metin['talep.bagli-degil']}>
          {metin['tl.ekle']}
        </Button>
      </header>
      {uyari === 'tamam' ? null : <p role="status">{metin[UYARI_ANAHTARLARI[uyari]]}</p>}
      {talepler.durum === 'olculemedi' ? (
        <p role="alert">{metin['talep.okunamadi']}</p>
      ) : talepler.durum === 'bos' ? (
        <p>{metin['tl.bos-yeni']}</p>
      ) : (
        <TaleplerListe kayitlar={talepler.satirlar.map(talepKaydi)} dil={lang} metin={metin} />
      )}
    </main>
  )
}
