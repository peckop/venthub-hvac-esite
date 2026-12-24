'use client'

import { useContext, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ds/button/Button'
import { ChoiceRow } from '@/components/ds/form/ChoiceRow'
import { FieldLabel } from '@/components/ds/form/FieldLabel'
import { TextField } from '@/components/ds/form/TextField'
import { GuideCard } from '@/components/ds/home/GuideCard'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bolumeKaydir } from '@/components/ds/shell/SectionRail'
import { Chip } from '@/components/ds/surface/Chip'
import { Panel } from '@/components/ds/surface/Panel'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import { BELGE_AC_OLAYI } from '@/components/kabuk/belge-pencere'
import type { Dil } from '@/lib/dil'
import { BELGE_TURLERI, belgeleriSuz, belgeMarkalari, doldur, istegeBelgeEkle, type BelgeKarti } from '@/lib/belgeler/suzgec'

export interface BelgelerAlaniProps {
  kartlar: readonly BelgeKarti[]
  dil: Dil
  /** Sözlük parçası: bu bileşenin gösterdiği tüm metinler (`belgelerGovdesi` doldurur). */
  metin: Record<string, string>
  /** Tür simgesi adresleri (`BELGE_TURLERI[].simge` → adres); varlık içe aktarımı sunucuda çözülür, istemci paketine girmez. */
  simgeler: Readonly<Record<string, string>>
  /** "Belge iste" hedefi (destek sayfası, `?konu=belge`); rota tablosunda yoksa `null` (düğme bağlantısız çizilir). */
  istek: string | null
  /** Adres sorgusundan gelen ilk arama sözcüğü (`?q=`, BL-38). */
  ilkQ?: string
  /** Marka adı → logo adresi (BL-12). Kaynak Markalar sayfasının `markaKartlari` çıktısıdır (`logo`, yalnız https); verilmeyen markada satır logosuz çizilir. */
  markaLogolari?: Readonly<Record<string, string>>
}

const SIRA_DUZENI = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-20)' } as const

/**
 * İndirme Merkezi alanı (TSR-156; şartname BL-6..BL-49): solda yapışkan süzgeç sütunu (arama, tür, marka), sağda sonuç satırı, kapak
 * ızgarası ve boş durum; telefonda süzgeç alttan paneldir. Prototip `templates/belgeler/Belgeler.dc.html`. Süzgeç durumu bu bileşende
 * (arama yazılırken sonuca kaydırılmaz; tür, marka ve temizleme başı ekranın üstünde kalmışsa kaydırır, BL-19).
 * PDF'li kart "İncele" olayı (`vh-belge-ac`) yollar, PDF'siz kart "Belge iste" bağlantısıdır (adres uydurulmaz: BL-26, OPS 22 Aralık).
 * Telefon düzeni `OlcuBaglam`'dan gelir (ilk çizim masaüstü, bağlanınca telefona geçer: `useMobil` ile aynı kural).
 */
export function BelgelerAlani({ kartlar, dil, metin, simgeler, istek, ilkQ = '', markaLogolari }: BelgelerAlaniProps) {
  const mobil = useContext(OlcuBaglam)
  const [tur, setTur] = useState<string[]>([])
  const [marka, setMarka] = useState<string[]>([])
  const [q, setQ] = useState(ilkQ)
  const [suzAcik, setSuzAcik] = useState(false)
  const sonucRef = useRef<HTMLDivElement>(null)
  /** Seçim değişimi sayacı (arama yazarken artmaz): artınca sonuç satırı gerekirse görünür alana kaydırılır. */
  const [kaydirSayac, setKaydirSayac] = useState(0)
  const M = (anahtar: string): string => metin[anahtar] ?? ''
  const sonuc = belgeleriSuz(kartlar, { tur, marka, q })
  const markalar = belgeMarkalari(kartlar)
  const aramaVar = q.trim() !== ''
  const secili = tur.length + marka.length + (aramaVar ? 1 : 0)

  /* BL-19: seçim değişince sonuç satırının başı ekranın üstünde kaldıysa yumuşak kayar; görünüyorsa kaymaz, arama yazarken hiç kaymaz. */
  useEffect(() => {
    if (kaydirSayac === 0) return
    const el = sonucRef.current
    if (el !== null && el.getBoundingClientRect().top < 0) bolumeKaydir(el)
  }, [kaydirSayac])

  const degistir = (ayarla: () => void) => {
    ayarla()
    setKaydirSayac((n) => n + 1)
  }
  const ogeDegistir = (liste: string[], oge: string): string[] => (liste.includes(oge) ? liste.filter((x) => x !== oge) : [...liste, oge])
  const turDegistir = (id: string) => degistir(() => setTur((onceki) => ogeDegistir(onceki, id)))
  const markaDegistir = (ad: string) => degistir(() => setMarka((onceki) => ogeDegistir(onceki, ad)))
  const temizle = () => degistir(() => { setTur([]); setMarka([]); setQ('') })

  const turAdi = (id: string): string => M(BELGE_TURLERI.find((t) => t.id === id)?.ad ?? '')
  const etiketler = [
    ...tur.map((id) => ({ kimlik: `t-${id}`, ad: turAdi(id), sil: () => turDegistir(id) })),
    ...marka.map((ad) => ({ kimlik: `m-${ad}`, ad, sil: () => markaDegistir(ad) })),
    ...(aramaVar ? [{ kimlik: 'q', ad: q, sil: () => degistir(() => setQ('')) }] : []),
  ]

  const suzgecler = (
    <div style={SIRA_DUZENI}>
      <TextField etiket={M('ds.belge-ara')} etiketGizli yerTutucu={M('ds.belge-ara-ph')} deger={q} onDeger={setQ} />
      <div role="group" aria-label={M('ds.belge-ne')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}>
        <FieldLabel>{M('ds.belge-ne')}</FieldLabel>
        {BELGE_TURLERI.map((t) => {
          const sayi = sonuc.turSayisi[t.id] ?? 0
          return (
            <ChoiceRow
              key={t.id}
              tur="cok"
              boy="kucuk"
              ikon={simgeler[t.simge]}
              baslik={M(t.ad)}
              sag={sayi > 0 ? String(sayi) : M('ds.belge-talep-kisa')}
              secili={tur.includes(t.id)}
              onClick={() => turDegistir(t.id)}
            />
          )
        })}
      </div>
      {markalar.length > 1 ? (
        <div role="group" aria-label={M('t.markalar')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}>
          <FieldLabel>{M('t.markalar')}</FieldLabel>
          {markalar.map((ad) => (
            <ChoiceRow key={ad} tur="cok" boy="kucuk" logo={markaLogolari?.[ad]} baslik={ad} sag={String(sonuc.markaSayisi[ad] ?? 0)} secili={marka.includes(ad)} onClick={() => markaDegistir(ad)} />
          ))}
        </div>
      ) : null}
    </div>
  )

  const eylemMetni = (k: BelgeKarti): string => {
    if (k.pdf === null) return M('ds.belge-iste')
    const boy = k.boy === null ? '' : ` · ${String(k.boy).replace('.', dil === 'en' ? '.' : ',')} MB`
    return `${M('ds.belge-incele')} · PDF${boy}`
  }
  const kartAc = (k: BelgeKarti) => () => {
    if (k.pdf !== null) window.dispatchEvent(new CustomEvent(BELGE_AC_OLAYI, { detail: { href: k.pdf, ad: k.ad } }))
  }
  const eksikTurler = tur.filter((id) => !kartlar.some((b) => b.tur === id))
  const bosIstek = istegeBelgeEkle(istek, eksikTurler)

  return (
    <div
      data-vh-belge-sayfa=""
      style={{ display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'var(--izgara-belge-sayfa)', gap: 'var(--bosluk-32)', alignItems: 'start' }}
    >
      {/* BL-45: prototip yan sütunu telefonda `display:none` ile DOM'da tutar (hiç çizilmemezlik değil); `hidden` aynı etkiyi verir (inline `display` yok). */}
      <aside
        data-vh-belge-yan=""
        hidden={mobil}
        aria-label={M('ds.belge-suz')}
        style={{
          position: 'sticky',
          top: 'calc(var(--kabuk-ust, 0px) + var(--rail-boy) + var(--bosluk-16))',
          transition: 'top var(--hareket-normal) var(--hareket-egri)',
          maxHeight: 'calc(100vh - var(--kabuk-ust, 0px) - var(--rail-boy) - var(--bosluk-32))',
          overflowY: 'auto',
          overflowX: 'hidden',
          scrollbarWidth: 'thin',
          paddingRight: 'var(--bosluk-4)',
        }}
      >
        {suzgecler}
      </aside>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', minWidth: 0 }}>
        <div
          ref={sonucRef}
          data-vh-belge-sonuc=""
          style={{
            scrollMarginTop: 'var(--capa-pay)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 'var(--bosluk-8) var(--bosluk-12)',
            minHeight: 'var(--hedef-min)',
            paddingBottom: 'var(--bosluk-12)',
            borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))',
          }}
        >
          {mobil ? <Button tur="cerceveli" onClick={() => setSuzAcik(true)}>{`${M('ds.belge-suz')}${secili > 0 ? ` · ${secili}` : ''}`}</Button> : null}
          <span role="status" aria-live="polite" style={{ fontSize: 'var(--size-body)', fontWeight: 700, color: 'hsl(var(--text-strong))', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
            {doldur(M('ds.belge-n'), { n: sonuc.liste.length })}
          </span>
          {etiketler.map((e) => (
            <Chip key={e.kimlik} secili onClick={e.sil} aria-label={doldur(M('ds.belge-kaldir'), { ad: e.ad })}>
              {e.kimlik === 'q' ? `“${e.ad}” ×` : `${e.ad} ×`}
            </Chip>
          ))}
          {etiketler.length > 0 ? <Button tur="baglanti" onClick={temizle}>{M('ds.belge-temizle')}</Button> : null}
        </div>
        {sonuc.liste.length > 0 ? (
          <div data-vh-belge-izgara="" style={{ display: 'grid', gridTemplateColumns: mobil ? 'var(--izgara-belge-mobil)' : 'var(--izgara-belge)', gap: mobil ? 'var(--bosluk-12)' : 'var(--bosluk-16)' }}>
            {sonuc.liste.map((k) => (
              <GuideCard
                key={k.kimlik}
                bicim="kapak"
                tur={M('ds.belge-katalog')}
                ad={k.ad}
                gorsel={k.kapak}
                eylem={eylemMetni(k)}
                href={k.pdf === null ? (k.istek ?? undefined) : undefined}
                onClick={k.pdf === null ? undefined : kartAc(k)}
                dil={dil === 'en' ? 'EN' : 'TR'}
              />
            ))}
          </div>
        ) : (
          <>
            <VerdictBox hal="bilgi" etiket={sonuc.turBos ? M('ds.belge-tur-bos') : M('tx.e_esleYok')} dil={dil === 'en' ? 'EN' : 'TR'}>
              {sonuc.turBos ? M('ds.belge-tur-bos-m') : M('ds.belge-yok')}
            </VerdictBox>
            <Button tur="cerceveli" href={bosIstek ?? undefined} style={{ alignSelf: 'flex-start' }}>
              {M('ds.belge-iste')}
            </Button>
          </>
        )}
      </div>
      <Panel
        acik={suzAcik && mobil}
        mobil
        sorma
        onKapat={() => setSuzAcik(false)}
        metin={metin}
        baslik={M('ds.belge-suz')}
        eylemler={{ ana: { ad: doldur(M('ds.belge-goster'), { n: sonuc.liste.length }), tur: 'cerceveli', onClick: () => setSuzAcik(false) } }}
      >
        {suzgecler}
      </Panel>
    </div>
  )
}
