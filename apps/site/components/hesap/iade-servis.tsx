'use client'

import { useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/ds/button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { FileField, SelectField, TextField } from '@/components/ds/form'
import { Panel } from '@/components/ds/surface/Panel'
import type { HesapAdresi } from '@/lib/hesap/adres'
import { EN_COK_FOTO, IADE_NEDENLERI, SERVIS_ZAMANLARI, type IadeOzeti } from './iade-servis-ortak'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'

/** Servis adresi seçiminin gördüğü alanlar: tarayıcıya yalnız bunlar gider (ad, telefon, adres satırı, posta kodu gitmez). */
export type ServisAdresi = Pick<HesapAdresi, 'id' | 'label' | 'district' | 'city'>

/**
 * Hesabım "İade ve servis" ekranı (TSR-199, HT-18..21, HT-25, HT-26; onaylı karar 6). Sipariş verisi, iade ve servis kaydı servisi yokken
 * ekran UÇSUZ çizilir: boş durum görünür kalır (gizlenmez), iki form prototipteki alanlarla çizilir ve "Gönder" yalnız "Gönderim henüz
 * açık değil" der; hiçbir ağ çağrısı, sunucu eylemi ya da dosya yükleme yapılmaz. Seçilen fotoğraflar yalnız ad olarak gösterilir.
 * Bu dilimde YOK: garanti sekmesi ve uyarıları, aşama çizelgesi, yazışma, onarım bedeli onayı (karar 6). Yan panel DS `Panel`dir
 * (masaüstü sağdan 480, telefonda alttan sayfa). Veritabanı alanları (iade tablosuna ürün, miktar, fotoğraf) STS-22 kartında: migration, Recep onayı.
 */

export interface IadeServisProps {
  metin: HesapMetni
  /** Servis adresi seçimi için kayıtlı adresler (okunamadıysa boş). */
  adresler: readonly ServisAdresi[]
  /** Özet sayıları (HT-19); iade kayıtları okunamadıysa null: kutular "0" değil "–" gösterir ve liste "okunamadı" der ("kayıt yok" değil). */
  ozet: IadeOzeti | null
  /** "Tekrar dene" bağlantısının adresi (bu sekmenin kendisi); yoksa bağlantı çizilmez. */
  yenileHref?: string
}

type AcikPanel = 'iade' | 'servis' | null
type Suzgec = 'hepsi' | 'servis' | 'iade'

const SUZGECLER: readonly { kod: Suzgec; anahtar: HesapAnahtari }[] = [
  { kod: 'hepsi', anahtar: 'isv.s-hepsi' },
  { kod: 'servis', anahtar: 'isv.s-servis' },
  { kod: 'iade', anahtar: 'isv.s-iade' },
]

const KART: React.CSSProperties = {
  boxSizing: 'border-box',
  background: 'hsl(var(--surface-card))',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderRadius: 'var(--radius-kart)',
}

const TELEFON_SORGUSU = '(max-width: 767px)'

/** Telefon genişliği (Panel alttan sayfa olur). Sunucu çizimi masaüstüdür; panel kapalı çizildiği için fark görünmez. */
function useTelefon(): boolean {
  return useSyncExternalStore(
    (degisti) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined
      const sorgu = window.matchMedia(TELEFON_SORGUSU)
      sorgu.addEventListener('change', degisti)
      return () => sorgu.removeEventListener('change', degisti)
    },
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(TELEFON_SORGUSU).matches,
    () => false,
  )
}

function FotoAlani({ m, dosyalar, onSec }: { m: (a: HesapAnahtari) => string; dosyalar: readonly string[]; onSec: (adlar: string[]) => void }) {
  return (
    <FileField
      baslik={m('isv.f-foto').replace('{n}', String(EN_COK_FOTO))}
      dugme={m('pk.gorsel-dugme')}
      dosyalar={[...dosyalar]}
      onSec={(secilen) => onSec(secilen.slice(0, EN_COK_FOTO).map((d) => d.name))}
    />
  )
}

function IadeFormu({ m }: { m: (a: HesapAnahtari) => string }) {
  const [siparis, setSiparis] = useState<string | null>(null)
  const [urun, setUrun] = useState<string | null>(null)
  const [miktar, setMiktar] = useState('')
  const [neden, setNeden] = useState<string | null>(null)
  const [aciklama, setAciklama] = useState('')
  const [dosyalar, setDosyalar] = useState<string[]>([])
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
      {/* Sipariş ve ürün seçenekleri sipariş servisinden gelir; servis yokken liste boştur. */}
      <SelectField baslik={m('isv.f-siparis')} secenekler={[]} secili={siparis} onSec={setSiparis} yerTutucu={m('isv.f-sec')} />
      <SelectField baslik={m('isv.f-urun')} secenekler={[]} secili={urun} onSec={setUrun} yerTutucu={m('isv.f-sec')} />
      <TextField etiket={m('isv.f-miktar')} deger={miktar} onDeger={setMiktar} sayisal />
      <SelectField
        baslik={m('isv.f-neden')}
        secenekler={IADE_NEDENLERI.map((n) => ({ deger: n.deger, ad: m(n.anahtar) }))}
        secili={neden}
        onSec={setNeden}
        yerTutucu={m('isv.f-sec')}
      />
      <TextField etiket={m('isv.f-aciklama')} deger={aciklama} onDeger={setAciklama} cokSatir />
      <FotoAlani m={m} dosyalar={dosyalar} onSec={setDosyalar} />
    </div>
  )
}

function ServisFormu({ m, adresler }: { m: (a: HesapAnahtari) => string; adresler: readonly ServisAdresi[] }) {
  const [cihaz, setCihaz] = useState<string | null>(null)
  const [cihazAdi, setCihazAdi] = useState('')
  const [seri, setSeri] = useState('')
  const [sorun, setSorun] = useState('')
  const [adres, setAdres] = useState<string | null>(null)
  const [adresMetni, setAdresMetni] = useState('')
  const [zaman, setZaman] = useState<string | null>(null)
  const [aciklama, setAciklama] = useState('')
  const [dosyalar, setDosyalar] = useState<string[]>([])
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
      {/* Siparişlerdeki ürünler ve cihaz parkı kaynakları yokken yalnız elle yazma seçeneği vardır. */}
      <SelectField baslik={m('isv.f-cihaz')} secenekler={[{ deger: 'elle', ad: m('isv.f-cihaz-elle') }]} secili={cihaz} onSec={setCihaz} yerTutucu={m('isv.f-sec')} />
      {cihaz === 'elle' ? <TextField etiket={m('isv.f-cihaz-ad')} deger={cihazAdi} onDeger={setCihazAdi} /> : null}
      <TextField etiket={m('isv.f-seri')} deger={seri} onDeger={setSeri} />
      <TextField etiket={m('isv.f-sorun')} deger={sorun} onDeger={setSorun} cokSatir aciklama={m('isv.f-sorun-ipucu')} />
      <SelectField
        baslik={m('isv.f-adres')}
        secenekler={[
          ...adresler.map((a) => ({ deger: a.id, ad: [a.label, a.district, a.city].filter((p) => p !== null && p !== '').join(' · ') })),
          { deger: 'baska', ad: m('isv.f-adres-elle') },
        ]}
        secili={adres}
        onSec={setAdres}
        yerTutucu={m('isv.f-sec')}
      />
      {adres === 'baska' ? <TextField etiket={m('isv.f-adres-yaz')} deger={adresMetni} onDeger={setAdresMetni} cokSatir /> : null}
      <SelectField
        baslik={m('isv.f-zaman')}
        secenekler={SERVIS_ZAMANLARI.map((z) => ({ deger: z.deger, ad: m(z.anahtar) }))}
        secili={zaman}
        onSec={setZaman}
        yerTutucu={m('isv.f-sec')}
      />
      <TextField etiket={m('isv.f-aciklama')} deger={aciklama} onDeger={setAciklama} cokSatir />
      <FotoAlani m={m} dosyalar={dosyalar} onSec={setDosyalar} />
    </div>
  )
}

/** Süzgece göre görünen kayıt sayısı: Hepsi = toplam, Servis = servis kaydı (kaynak yok, 0), İade = iade kayıtları. */
function suzulenSayi(ozet: IadeOzeti, suzgec: Suzgec): number {
  if (suzgec === 'servis') return ozet.acikServis
  if (suzgec === 'iade') return ozet.iade
  return ozet.toplam
}

export function IadeServis({ metin, adresler, ozet, yenileHref }: IadeServisProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const telefon = useTelefon()
  const [panel, setPanel] = useState<AcikPanel>(null)
  const [suzgec, setSuzgec] = useState<Suzgec>('hepsi')
  const [kapali, setKapali] = useState(false)

  const ac = (hedef: Exclude<AcikPanel, null>) => {
    setKapali(false)
    setPanel(hedef)
  }
  const kapat = () => setPanel(null)

  return (
    <>
      <PageTitle baslik={m('isv.baslik')}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
          <Button tur="cerceveli" type="button" onClick={() => ac('iade')}>
            {m('isv.iade-baslat')}
          </Button>
          <Button tur="cerceveli" type="button" onClick={() => ac('servis')}>
            {m('isv.servis-ac')}
          </Button>
        </div>
      </PageTitle>
      <div role="group" aria-label={m('isv.ozet-aria')} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 9rem), 1fr))', gap: 'var(--space-grid)' }}>
        {(
          [
            ['isv.o-acik-servis', ozet?.acikServis],
            ['isv.o-bekleyen-iade', ozet?.bekleyenIade],
            ['isv.o-toplam', ozet?.toplam],
          ] as const
        ).map(([anahtar, sayi]) => (
          <div key={anahtar} style={{ ...KART, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', padding: 'var(--bosluk-12) var(--bosluk-16)' }}>
            <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{m(anahtar)}</span>
            <strong style={{ fontSize: 'var(--size-h3)', fontVariantNumeric: 'tabular-nums' }}>{sayi ?? '–'}</strong>
          </div>
        ))}
      </div>
      <div role="group" aria-label={m('isv.liste-aria')} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
        {SUZGECLER.map((s) => (
          <Button key={s.kod} tur={suzgec === s.kod ? 'ana' : 'cerceveli'} type="button" aria-pressed={suzgec === s.kod} onClick={() => setSuzgec(s.kod)}>
            {m(s.anahtar)}
          </Button>
        ))}
      </div>
      {ozet === null ? (
        // Okuma başarısız: "kayıt yok" DEĞİL, "şu an okunamadı"; yeniden deneme bağlantısıyla.
        <div style={{ ...KART, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-24)' }}>
          <p role="alert" style={{ margin: 0, fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>
            {m('hesap.liste.okunamadi')}
          </p>
          {yenileHref === undefined ? null : (
            <Button tur="baglanti" href={yenileHref}>
              {m('ck.r-tekrar')}
            </Button>
          )}
        </div>
      ) : (
        <p style={{ ...KART, margin: 0, padding: 'var(--bosluk-24)', fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>
          {suzulenSayi(ozet, suzgec) === 0 ? m('isv.bos') : m('isv.kayit-n').replace('{n}', String(suzulenSayi(ozet, suzgec)))}
        </p>
      )}
      <Panel
        acik={panel !== null}
        onKapat={kapat}
        baslik={panel === 'servis' ? m('isv.servis-ac') : m('isv.iade-baslat')}
        mobil={telefon}
        genislik={480}
        sorma
        metin={{ 't.kapat': m('t.kapat'), 't.vazgec': m('t.vazgec') }}
        eylemler={{ ana: { ad: m('isv.gonder'), onClick: () => setKapali(true) }, ikincil: { ad: m('t.vazgec'), onClick: kapat } }}
      >
        {panel === 'iade' ? <IadeFormu m={m} /> : null}
        {panel === 'servis' ? <ServisFormu m={m} adresler={adresler} /> : null}
        {kapali ? (
          <p role="status" style={{ margin: 0, fontSize: 'var(--size-body)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>
            {m('geriarama.kapali')}
          </p>
        ) : null}
      </Panel>
    </>
  )
}
