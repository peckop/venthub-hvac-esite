'use client'

import { useRouter } from 'next/navigation'
import { useId, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/ds/button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { Panel } from '@/components/ds/surface/Panel'
import type { Dil } from '@/lib/dil'
import type { HesapIade } from '@/lib/hesap/iade'
import type { IadeEylemGirdisi, IadeEylemSonucu } from '@/lib/hesap/iade-islemleri'
import { IADE_GRUPLARI } from '@/lib/hesap/iade-ortak'
import { GarantiTablosu, bugunTarihi, type GarantiBosDurumu, type GarantiSatiri } from './garanti-tablosu'
import { BOS_IADE, BOS_SERVIS, fotoKapaliMetni, IadeFormu, type IadeAlanlari, iadeDogrula, ServisFormu, type ServisAdresi, type ServisAlanlari } from './iade-servis-form'
import { IadeDetay } from './iade-servis-detay'
import { IadeListesi } from './iade-servis-liste'
import { iadeOzeti, iadeSatiri, iadeSecilebilirSiparisler, type IadeSiparisi } from './iade-servis-ortak'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'

export type { ServisAdresi } from './iade-servis-form'

/**
 * Hesabım "İade ve servis" ekranı (TSR-199; TSR-255 ALT-409). İADE tarafı BAĞLIDIR: kullanıcının iade kayıtları durum eşlemesiyle (3 adımlı aşama, Açık /
 * Çözüldü / Kapandı grupları) gruplu tabloda ve seçili talep panelinde görünür; "İade başlat" formu (sipariş, ürün, miktar, neden, açıklama) sunucu eylemiyle
 * talep açar. Durum istemciden YAZILMAZ (kural 11): eylem yalnız sipariş, kalem, miktar, neden ve açıklama taşır. SERVİS tarafı (servis formu, fotoğraf yükleme,
 * yazışma "Gönder", garanti sekmesi satırı) ÇİZİLİR ama BASINCA hiçbir ağ çağrısı yapmaz ve "Gönderim henüz açık değil" der (sahte başarı yok); kaynağı olmayan
 * özet kutuları (Açık Servis, Garantide Ürün) "0" değil "–" yazar; Toplam Talep yalnız iadeyi sayar (karar E0).
 * h1 karşılamadır ("Merhaba, {ad}"); "İade ve Servis" 18/700 kart başlığıdır ve iki başlatma düğmesi onunla aynı satırdadır. İade okunamazsa "kayıt yok" yazılmaz:
 * "okunamadı" ve "Tekrar dene". Yan panel DS `Panel`dir (masaüstünde sağdan 480, telefonda alttan sayfa).
 */

export interface IadeServisProps {
  metin: HesapMetni
  /** h1: prototipte bu sekmede de karşılamadır ("Merhaba, {ad}"); sayfa çözer. */
  karsilama: string
  dil: Dil
  /** Servis adresi seçimi için kayıtlı adresler (okunamadıysa boş). */
  adresler: readonly ServisAdresi[]
  /** Kullanıcının iade kayıtları (en yeni önce); okunamadıysa null: özet "–" olur ve liste "okunamadı" der ("kayıt yok" değil). */
  iadeler: readonly HesapIade[] | null
  /** Sipariş seçici ve kayıt satırlarının sipariş numarası için siparişler; okunamadıysa null (form "okunamadı" der, seçenek yok). */
  siparisler: readonly IadeSiparisi[] | null
  /** "Tekrar dene" bağlantısının adresi (bu sekmenin kendisi); yoksa bağlantı çizilmez. */
  yenileHref?: string
  /** İade talebi sunucu eylemi; verilmezse "İade başlat" da gönderemez ve "henüz açık değil" der. */
  iadeEylemi?: (girdi: IadeEylemGirdisi) => Promise<IadeEylemSonucu>
  /**
   * "Garantili ürünlerim" satırları (STS-58, IS-13). Garantinin veri kaynağı (satış ve stok kaydı) gelince bağlanır: bugün sayfa HİÇ satır vermez, sekme boş durumda kalır
   * ve tarih ya da cihaz uydurulmaz.
   */
  garantiler?: readonly GarantiSatiri[]
  /** Satır yokken hangi yazı (prototip `grBosYazi`): kaynak yokken "eşleşti, cihaz bulunamadı" (`bos`, IS-13 A). */
  garantiBos?: GarantiBosDurumu
  /** Kalan gün hesabının bugünü (YYYY-MM-DD); verilmezse Türkiye takvim günü. Testler sabitler. */
  bugun?: string
  /** Açılış süzgeci (ölçüm yolu garanti sekmesini doğrudan açar); gerçek sayfa vermez, "hepsi". */
  baslangicSuzgec?: Suzgec
}

type AcikPanel = 'iade' | 'servis' | null
export type Suzgec = 'hepsi' | 'servis' | 'iade' | 'garanti'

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

export function IadeServis({ metin, karsilama, dil, adresler, iadeler, siparisler, yenileHref, iadeEylemi, garantiler = [], garantiBos = 'bos', bugun, baslangicSuzgec = 'hepsi' }: IadeServisProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const router = useRouter()
  const baslikId = useId()
  const telefon = useTelefon()
  const [panel, setPanel] = useState<AcikPanel>(null)
  const [suzgec, setSuzgec] = useState<Suzgec>(baslangicSuzgec)
  const [secili, setSecili] = useState<string | null>(null)
  const [bildirim, setBildirim] = useState<string | null>(null)
  const [kapali, setKapali] = useState(false)
  const [hata, setHata] = useState<string | null>(null)
  const [gonderiyor, setGonderiyor] = useState(false)
  const gonderKilidi = useRef(false)
  const [iade, setIade] = useState<IadeAlanlari>(BOS_IADE)
  const [servis, setServis] = useState<ServisAlanlari>(BOS_SERVIS)

  const tumSiparisler = siparisler ?? []
  const secilebilir = iadeSecilebilirSiparisler(tumSiparisler)
  const ozet = iadeler === null ? null : iadeOzeti(iadeler)
  const garanti = suzgec === 'garanti'
  // Servis kaydı kaynağı yok: "Servis" süzgeci boş kalır. Hepsi ve İade iade kayıtlarını gösterir.
  const satirlar = iadeler === null || suzgec === 'servis' ? [] : iadeler.map((i) => iadeSatiri(i, tumSiparisler))
  const siraliSatirlar = IADE_GRUPLARI.flatMap((g) => satirlar.filter((s) => s.grup === g))
  // Seçim yokken (ya da seçili kayıt süzgeçte yokken) listenin ilk kaydı seçilidir: detay boş kalmaz.
  const seciliSatir = siraliSatirlar.find((s) => s.id === secili) ?? siraliSatirlar[0] ?? null
  const sayi = garanti ? garantiler.length : satirlar.length
  const okunamadi = iadeler === null && !garanti

  const ac = (hedef: Exclude<AcikPanel, null>) => {
    // Panel her açılışta boş form ve temiz ileti ile açılır (içerik kapanınca atılır).
    setKapali(false)
    setHata(null)
    setBildirim(null)
    gonderKilidi.current = false
    setIade(BOS_IADE)
    setServis(BOS_SERVIS)
    setPanel(hedef)
  }
  const kapat = () => setPanel(null)

  const gonder = async () => {
    // Kilit ref'tedir: aynı turda ikinci tık (state henüz güncellenmemişken) ve başarıdan sonra aynı formu yeniden göndermek engellenir; panel yeniden
    // açılınca (`ac`) kilit kalkar. Asıl kapı sunucudur (aynı sipariş ve ürün için açık talep varsa reddeder).
    if (gonderKilidi.current) return
    // Servis: çizilir, gönderilmez (IS-18/IS-19 A): doğrulama yok, ağ yok, mesaj ekleme yok.
    if (panel === 'servis' || (panel === 'iade' && iadeEylemi === undefined)) {
      setHata(null)
      setKapali(true)
      return
    }
    const dogru = iadeDogrula(iade, secilebilir)
    if (dogru.tur === 'hata') {
      setKapali(false)
      setHata(dogru.kod === 'miktar' ? m('isv.h-miktar').replace('{n}', String(dogru.adet)) : dogru.kod === 'uzun' ? m('hesap.form.uzun') : m('isv.h-iade'))
      return
    }
    if (iadeEylemi === undefined) return
    setHata(null)
    gonderKilidi.current = true
    setGonderiyor(true)
    let sonuc: IadeEylemSonucu | null
    try {
      sonuc = await iadeEylemi({
        order_id: dogru.siparisId,
        kalem_id: dogru.kalemId,
        miktar: dogru.miktar,
        reason: dogru.neden as IadeEylemGirdisi['reason'],
        ...(iade.aciklama.trim() === '' ? {} : { description: iade.aciklama.trim() }),
      })
    } catch {
      // Eylem reddedildi (ağ, sunucu): ham hata ekrana gitmez.
      sonuc = null
    }
    setGonderiyor(false)
    if (sonuc === null || sonuc.tur === 'hata') {
      gonderKilidi.current = false
      setHata(sonuc === null ? m('hesap.hata.ag') : m(sonuc.sozlukAnahtari as HesapAnahtari))
      return
    }
    if (sonuc.tur === 'acik_talep_var') {
      // Aynı sipariş ve ürün için açık talep zaten var (ör. önceki gönderimin yanıtı kayboldu): mevcut talebin numarası gösterilir, liste yenilenir.
      // Metin GEÇİCİ olarak mevcut anahtarlardan kurulur ("Açık talepler: {no}"); ayrı ileti anahtarı I18N'de bekliyor (raporda).
      gonderKilidi.current = false
      setHata(`${m('isv.g-acik')}: ${sonuc.no}`)
      router.refresh()
      return
    }
    // Başarı: form kapanır, yeni kayıt seçilir ve süzgeç "Hepsi" olur; liste sunucudan yeniden okunur. Fotoğraf seçildiyse gönderilmediği söylenir (yükleme yok).
    setPanel(null)
    setSuzgec('hepsi')
    setSecili(sonuc.id)
    const ok = m('isv.ok-iade').replace('{no}', sonuc.no)
    setBildirim(iade.dosyalar.length > 0 ? `${ok} ${fotoKapaliMetni(m)}` : ok)
    router.refresh()
  }

  const ozetSayilari = [
    ['isv.o-acik-servis', ozet === null ? null : ozet.acikServis],
    ['isv.o-bekleyen-iade', ozet === null ? null : ozet.bekleyenIade],
    // Garantideki cihaz kaynağı yok: "0" değil "–".
    ['isv.o-garantide', null],
    ['isv.o-toplam', ozet === null ? null : ozet.toplam],
  ] as const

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
            <Button tur="ana" type="button" onClick={() => ac('servis')}>
              {m('isv.servis-ac')}
            </Button>
          </div>
        </div>
        {bildirim === null ? null : (
          <div role="status" style={{ ...KART, padding: 'var(--bosluk-12)', fontWeight: 700 }}>
            {bildirim}
          </div>
        )}
        <div role="group" aria-label={m('isv.ozet-aria')} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 9rem), 1fr))', gap: 'var(--space-grid)' }}>
          {ozetSayilari.map(([anahtar, deger]) => (
            <div key={anahtar} style={{ ...KART, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', padding: 'var(--bosluk-12) var(--bosluk-16)' }}>
              <span style={{ fontSize: 'var(--size-caption)', fontWeight: 700, color: 'hsl(var(--text-body))', textTransform: 'uppercase' }}>{m(anahtar)}</span>
              <strong style={{ fontSize: 'var(--size-h3)', fontVariantNumeric: 'tabular-nums' }}>{deger ?? '–'}</strong>
            </div>
          ))}
        </div>
        <div role="tablist" aria-label={m('isv.baslik')} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
          {SUZGECLER.map((s) => (
            <Button
              key={s.kod}
              tur={suzgec === s.kod ? 'ana' : 'cerceveli'}
              type="button"
              role="tab"
              aria-selected={suzgec === s.kod}
              onClick={() => setSuzgec(s.kod)}
            >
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
          <div data-isv-ikili={!garanti && seciliSatir !== null ? 'detayli' : 'tek'}>
            <section aria-label={garanti ? m('isv.gr-liste') : m('isv.liste')} style={{ ...KART, overflow: 'hidden', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-8) var(--bosluk-12)', background: 'hsl(var(--surface-inset))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', fontSize: 'var(--size-body)', fontWeight: 700 }}>
                <span>{garanti ? m('isv.gr-liste') : m('isv.liste')}</span>
                <span>{garanti ? m('isv.gr-n').replace('{n}', String(sayi)) : m('isv.kayit-n').replace('{n}', String(sayi))}</span>
              </div>
              {garanti ? (
                <GarantiTablosu m={m} dil={dil} satirlar={garantiler} bosDurum={garantiBos} bugun={bugun ?? bugunTarihi()} onServis={() => ac('servis')} />
              ) : sayi === 0 ? (
                <p style={{ margin: 0, padding: 'var(--bosluk-16) var(--bosluk-12)', fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>{m('isv.bos')}</p>
              ) : (
                <IadeListesi m={m} dil={dil} satirlar={satirlar} seciliId={seciliSatir?.id ?? null} onSec={setSecili} />
              )}
            </section>
            {!garanti && seciliSatir !== null ? <IadeDetay key={seciliSatir.id} m={m} dil={dil} satir={seciliSatir} /> : null}
          </div>
        )}
      </section>
      <Panel
        acik={panel !== null}
        onKapat={kapat}
        baslik={panel === 'servis' ? m('isv.servis-ac') : m('isv.iade-baslat')}
        mobil={telefon}
        genislik={480}
        sorma
        hata={hata ?? undefined}
        metin={{ 't.kapat': m('t.kapat'), 't.vazgec': m('t.vazgec') }}
        eylemler={{ ana: { ad: m('isv.gonder'), onClick: () => void gonder(), disabled: gonderiyor }, ikincil: { ad: m('t.vazgec'), onClick: kapat } }}
      >
        {panel === 'iade' ? (
          <IadeFormu
            m={m}
            dil={dil}
            d={iade}
            g={(e) => setIade((o) => ({ ...o, ...e }))}
            siparisler={secilebilir}
            okunamadi={siparisler === null}
          />
        ) : null}
        {panel === 'servis' ? <ServisFormu m={m} dil={dil} adresler={adresler} siparisler={secilebilir} d={servis} g={(e) => setServis((o) => ({ ...o, ...e }))} /> : null}
        {kapali ? (
          <p role="status" style={{ margin: 0, fontSize: 'var(--size-body)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>
            {m('geriarama.kapali')}
          </p>
        ) : null}
      </Panel>
    </>
  )
}
