'use client'

import { useId, useState, useSyncExternalStore } from 'react'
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
 * Prototip düzeni (ALT-392, Hesap.dc A4, F3..F6): h1 karşılamadır ("Merhaba, {ad}"); "İade ve Servis" 18/700 kart başlığıdır ve iki başlatma
 * düğmesi kartın başlık satırındadır; dört özet kutusu (Açık Servis, Bekleyen İade, Garantide Ürün, Toplam Talep), dört süzgeç (Hepsi, Servis, İade,
 * Garantili ürünlerim), "Kayıt Listesi (Gruplu)" başlığı ve sağda "N kayıt" HER ZAMAN görünür, boş metin altındadır. "Garantili ürünlerim" süzgeci
 * kart başlığını ve sayacı ("0 cihaz") değiştirir; cihaz kaynağı yok. Boş gönderimde formun altında TEK satır hata (iade ve servis ayrı metin),
 * alan başına hata YOK. Bu dilimde YOK: dolu cihaz ve kayıt listesi, aşama çizelgesi, yazışma, onarım bedeli onayı (karar 6). Yan panel DS `Panel`dir
 * (masaüstü sağdan 520, telefonda alttan sayfa). Veritabanı alanları (iade tablosuna ürün, miktar, fotoğraf) STS-22 kartında: migration, Recep onayı.
 */

export interface IadeServisProps {
  metin: HesapMetni
  /** h1: prototipte bu sekmede de karşılamadır ("Merhaba, {ad}"); sayfa çözer. */
  karsilama: string
  /** Servis adresi seçimi için kayıtlı adresler (okunamadıysa boş). */
  adresler: readonly ServisAdresi[]
  /** Özet sayıları (HT-19); iade kayıtları okunamadıysa null: kutular "0" değil "–" gösterir ve liste "okunamadı" der ("kayıt yok" değil). */
  ozet: IadeOzeti | null
  /** "Tekrar dene" bağlantısının adresi (bu sekmenin kendisi); yoksa bağlantı çizilmez. */
  yenileHref?: string
}

type AcikPanel = 'iade' | 'servis' | null
type Suzgec = 'hepsi' | 'servis' | 'iade' | 'garanti'

const SUZGECLER: readonly { kod: Suzgec; anahtar: HesapAnahtari }[] = [
  { kod: 'hepsi', anahtar: 'isv.s-hepsi' },
  { kod: 'servis', anahtar: 'isv.s-servis' },
  { kod: 'iade', anahtar: 'isv.s-iade' },
  { kod: 'garanti', anahtar: 'isv.s-garanti' },
]

const KART: React.CSSProperties = {
  boxSizing: 'border-box',
  background: 'hsl(var(--surface-card))',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderRadius: 'var(--radius-kart)',
}

const TELEFON_SORGUSU = '(max-width: 767px)'

/** Garantide ürün (cihaz) kaynağı yok (sevk edilmiş seri numaralı cihaz okuması gelmedi): sayı 0, "hesabınıza bağlı cihaz bulunamadı" boş hâli. */
const GARANTIDE_URUN = 0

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

interface IadeAlanlari {
  siparis: string | null
  urun: string | null
  miktar: string
  neden: string | null
  aciklama: string
  dosyalar: string[]
}

interface ServisAlanlari {
  cihaz: string | null
  cihazAdi: string
  seri: string
  sorun: string
  adres: string | null
  adresMetni: string
  zaman: string | null
  aciklama: string
  dosyalar: string[]
}

const BOS_IADE: IadeAlanlari = { siparis: null, urun: null, miktar: '', neden: null, aciklama: '', dosyalar: [] }
const BOS_SERVIS: ServisAlanlari = { cihaz: null, cihazAdi: '', seri: '', sorun: '', adres: null, adresMetni: '', zaman: null, aciklama: '', dosyalar: [] }

const dolu = (d: string): boolean => d.trim() !== ''

/** İade zorunlu alanları: sipariş, ürün, miktar, neden (HT-25). Biri eksikse formun altında tek hata satırı çıkar. */
function iadeEksik(d: IadeAlanlari): boolean {
  return d.siparis === null || d.urun === null || !dolu(d.miktar) || d.neden === null
}

/** Servis zorunlu alanları: cihaz (elle yazılacaksa adı), sorun, servis adresi (başka adressa yazısı), uygun zaman (HT-26). */
function servisEksik(d: ServisAlanlari): boolean {
  return d.cihaz === null || (d.cihaz === 'elle' && !dolu(d.cihazAdi)) || !dolu(d.sorun) || d.adres === null || (d.adres === 'baska' && !dolu(d.adresMetni)) || d.zaman === null
}

function IadeFormu({ m, d, g }: { m: (a: HesapAnahtari) => string; d: IadeAlanlari; g: (e: Partial<IadeAlanlari>) => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
      {/* Sipariş ve ürün seçenekleri sipariş servisinden gelir; servis yokken liste boştur. */}
      <SelectField baslik={m('isv.f-siparis')} secenekler={[]} secili={d.siparis} onSec={(siparis) => g({ siparis })} yerTutucu={m('isv.f-sec')} />
      <SelectField baslik={m('isv.f-urun')} secenekler={[]} secili={d.urun} onSec={(urun) => g({ urun })} yerTutucu={m('isv.f-sec')} />
      <TextField etiket={m('isv.f-miktar')} deger={d.miktar} onDeger={(miktar) => g({ miktar })} sayisal />
      <SelectField
        baslik={m('isv.f-neden')}
        secenekler={IADE_NEDENLERI.map((n) => ({ deger: n.deger, ad: m(n.anahtar) }))}
        secili={d.neden}
        onSec={(neden) => g({ neden })}
        yerTutucu={m('isv.f-sec')}
      />
      <TextField etiket={m('isv.f-aciklama')} deger={d.aciklama} onDeger={(aciklama) => g({ aciklama })} cokSatir />
      <FotoAlani m={m} dosyalar={d.dosyalar} onSec={(dosyalar) => g({ dosyalar })} />
    </div>
  )
}

function ServisFormu({
  m,
  adresler,
  d,
  g,
}: {
  m: (a: HesapAnahtari) => string
  adresler: readonly ServisAdresi[]
  d: ServisAlanlari
  g: (e: Partial<ServisAlanlari>) => void
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
      {/* Siparişlerdeki ürünler ve cihaz parkı kaynakları yokken yalnız elle yazma seçeneği vardır. */}
      <SelectField baslik={m('isv.f-cihaz')} secenekler={[{ deger: 'elle', ad: m('isv.f-cihaz-elle') }]} secili={d.cihaz} onSec={(cihaz) => g({ cihaz })} yerTutucu={m('isv.f-sec')} />
      {d.cihaz === 'elle' ? <TextField etiket={m('isv.f-cihaz-ad')} deger={d.cihazAdi} onDeger={(cihazAdi) => g({ cihazAdi })} /> : null}
      <TextField etiket={m('isv.f-seri')} deger={d.seri} onDeger={(seri) => g({ seri })} />
      <TextField etiket={m('isv.f-sorun')} deger={d.sorun} onDeger={(sorun) => g({ sorun })} cokSatir aciklama={m('isv.f-sorun-ipucu')} />
      <SelectField
        baslik={m('isv.f-adres')}
        secenekler={[
          ...adresler.map((a) => ({ deger: a.id, ad: [a.label, a.district, a.city].filter((p) => p !== null && p !== '').join(' · ') })),
          { deger: 'baska', ad: m('isv.f-adres-elle') },
        ]}
        secili={d.adres}
        onSec={(adres) => g({ adres })}
        yerTutucu={m('isv.f-sec')}
      />
      {d.adres === 'baska' ? <TextField etiket={m('isv.f-adres-yaz')} deger={d.adresMetni} onDeger={(adresMetni) => g({ adresMetni })} cokSatir /> : null}
      <SelectField
        baslik={m('isv.f-zaman')}
        secenekler={SERVIS_ZAMANLARI.map((z) => ({ deger: z.deger, ad: m(z.anahtar) }))}
        secili={d.zaman}
        onSec={(zaman) => g({ zaman })}
        yerTutucu={m('isv.f-sec')}
      />
      <TextField etiket={m('isv.f-aciklama')} deger={d.aciklama} onDeger={(aciklama) => g({ aciklama })} cokSatir />
      <FotoAlani m={m} dosyalar={d.dosyalar} onSec={(dosyalar) => g({ dosyalar })} />
    </div>
  )
}

/** Süzgece göre görünen kayıt sayısı: Hepsi = toplam, Servis = servis kaydı (kaynak yok, 0), İade = iade kayıtları, Garantili = cihaz kaynağı yok (0). */
function suzulenSayi(ozet: IadeOzeti, suzgec: Suzgec): number {
  if (suzgec === 'garanti') return GARANTIDE_URUN
  if (suzgec === 'servis') return ozet.acikServis
  if (suzgec === 'iade') return ozet.iade
  return ozet.toplam
}

export function IadeServis({ metin, karsilama, adresler, ozet, yenileHref }: IadeServisProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const baslikId = useId()
  const telefon = useTelefon()
  const [panel, setPanel] = useState<AcikPanel>(null)
  const [suzgec, setSuzgec] = useState<Suzgec>('hepsi')
  const [kapali, setKapali] = useState(false)
  const [hata, setHata] = useState(false)
  const [iade, setIade] = useState<IadeAlanlari>(BOS_IADE)
  const [servis, setServis] = useState<ServisAlanlari>(BOS_SERVIS)

  const ac = (hedef: Exclude<AcikPanel, null>) => {
    // Panel her açılışta boş form ve temiz ileti ile açılır (içerik kapanınca atılır).
    setKapali(false)
    setHata(false)
    setIade(BOS_IADE)
    setServis(BOS_SERVIS)
    setPanel(hedef)
  }
  const kapat = () => setPanel(null)
  const gonder = () => {
    const eksik = panel === 'servis' ? servisEksik(servis) : iadeEksik(iade)
    setHata(eksik)
    setKapali(!eksik)
  }

  const garanti = suzgec === 'garanti'
  const sayi = ozet === null ? null : suzulenSayi(ozet, suzgec)
  const ozetSayilari = [
    ['isv.o-acik-servis', ozet?.acikServis],
    ['isv.o-bekleyen-iade', ozet?.bekleyenIade],
    ['isv.o-garantide', ozet === null ? undefined : GARANTIDE_URUN],
    ['isv.o-toplam', ozet?.toplam],
  ] as const
  const okunamadi = ozet === null && !garanti

  return (
    <>
      <PageTitle baslik={karsilama} />
      <section aria-labelledby={baslikId} style={{ ...KART, display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)', padding: 'var(--bosluk-12)', minWidth: 0 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12) var(--bosluk-24)' }}>
          <h2 id={baslikId} style={{ margin: 0, fontSize: 'var(--size-h3)', fontWeight: 700 }}>
            {m('isv.baslik')}
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
            <Button tur="cerceveli" type="button" onClick={() => ac('iade')}>
              {m('isv.iade-baslat')}
            </Button>
            <Button tur="cerceveli" type="button" onClick={() => ac('servis')}>
              {m('isv.servis-ac')}
            </Button>
          </div>
        </div>
        <div role="group" aria-label={m('isv.ozet-aria')} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 9rem), 1fr))', gap: 'var(--space-grid)' }}>
          {ozetSayilari.map(([anahtar, deger]) => (
            <div key={anahtar} style={{ ...KART, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', padding: 'var(--bosluk-12) var(--bosluk-16)' }}>
              <span style={{ fontSize: 'var(--size-caption)', fontWeight: 700, color: 'hsl(var(--text-body))' }}>{m(anahtar)}</span>
              <strong style={{ fontSize: 'var(--size-h3)', fontVariantNumeric: 'tabular-nums' }}>{deger ?? '–'}</strong>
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
        {okunamadi ? (
          // Okuma başarısız: "kayıt yok" DEĞİL, "şu an okunamadı"; yeniden deneme bağlantısıyla.
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-12)' }}>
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: '0 var(--bosluk-8)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', fontSize: 'var(--size-body)', fontWeight: 700 }}>
              <span>{garanti ? m('isv.gr-liste') : m('isv.liste')}</span>
              <span>{garanti ? m('isv.gr-n').replace('{n}', String(sayi ?? 0)) : m('isv.kayit-n').replace('{n}', String(sayi ?? 0))}</span>
            </div>
            {sayi === 0 ? (
              <p style={{ margin: 0, fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>{garanti ? m('isv.gr-bos') : m('isv.bos')}</p>
            ) : null}
          </div>
        )}
      </section>
      <Panel
        acik={panel !== null}
        onKapat={kapat}
        baslik={panel === 'servis' ? m('isv.servis-ac') : m('isv.iade-baslat')}
        mobil={telefon}
        genislik={520}
        sorma
        hata={hata ? (panel === 'servis' ? m('isv.h-servis') : m('isv.h-iade')) : undefined}
        metin={{ 't.kapat': m('t.kapat'), 't.vazgec': m('t.vazgec') }}
        eylemler={{ ana: { ad: m('isv.gonder'), onClick: gonder }, ikincil: { ad: m('t.vazgec'), onClick: kapat } }}
      >
        {panel === 'iade' ? <IadeFormu m={m} d={iade} g={(e) => setIade((o) => ({ ...o, ...e }))} /> : null}
        {panel === 'servis' ? <ServisFormu m={m} adresler={adresler} d={servis} g={(e) => setServis((o) => ({ ...o, ...e }))} /> : null}
        {kapali ? (
          <p role="status" style={{ margin: 0, fontSize: 'var(--size-body)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>
            {m('geriarama.kapali')}
          </p>
        ) : null}
      </Panel>
    </>
  )
}
