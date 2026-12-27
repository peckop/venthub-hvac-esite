'use client'

import { useCallback, useContext, useEffect, useState, useSyncExternalStore } from 'react'

import { Button } from '@/components/ds/button/Button'
import { PanoOzet, type PanoOzetOge } from '@/components/ds/data/PanoOzet'
import { DepoKapsamiBaglam } from '@/components/ds/listing/DepoKapsami'
import { FilterRail, type FilterRailBlok } from '@/components/ds/listing/FilterRail'
import { ListToolbar } from '@/components/ds/listing/ListToolbar'
import { Chip } from '@/components/ds/surface/Chip'
import { IstemciListe } from '@/components/panel/liste'
import { ACIK_DURUMLAR, durumAnahtari, LISTE_DURUMLARI } from '@/lib/panel/teklifler/durum'
import type { ListeDurumu } from '@/lib/panel/liste/tipler'
import { acikSayisi, CEVAP_GUN, durumPayi, HIZLI_KAPALI, hizliCoz, type HizliKimlik, hizliSayilari, hizliUyar, kazanmaOrani, panoSutunlari, paraToplami, siteKaynagiMi, tarihUyar as tarihUyarKaydi, tutarYazisi } from '@/lib/panel/teklifler/gorunum'
import { doldur } from '@/lib/panel/teklifler/doldur'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import type { TarihAraligi } from '@/lib/panel/teklifler/suzgec'

import { gorunumDeposuKur, TeklifAracSag } from './arac-sag'
import { useBaslikOzetiYuvasi } from './baslik-ozeti'
import { useEkranSuzgeciYuvasi } from './ekran-suzgeci'
import { useIcGenislik } from './ic-genislik'
import { OnizlemePaneli } from './onizleme-paneli'
import { onizlemeAcikMi, onizlemeTercihiAbone, onizlemeTercihiEtkin, onizlemeTercihiOku, onizlemeTercihiYaz } from './onizleme-tercihi'
import { aramaMetni, gecikmeYazisi, satirEylemleri, teklifBakisi, teklifSutunlari } from './tablo'
import { TeklifPanosu } from './teklif-panosu'

/**
 * Teklifler listesi (STS-141): SALT OKUNUR. Ortak panel liste kalıbının İSTEMCİ kipiyle (`IstemciListe`) çizilir: arama, durum süzgeci, sıralama, sayfalama, satır önizleme,
 * numara menüsü, Tablo · Kart · Pano · Takvim TEK seçici (ek görünümler), durum şeridi (özet yazısı). Teklifler'e özgü parçalar: sayaç kartları, durum payı çubuğu ve sol rayın
 * "Görünümler" (hızlı görünümler + adla kaydedilenler) ile "Tarih" blokları (prototip FilterRail). Durum adreste durur (`?hz=`, `?tarih=`, `?kaynak=site`; yazım
 * `history.replaceState`, geri tuşu ve kayıtlı görünüm açılışı `popstate` ile okunur).
 *
 * Yazan HİÇBİR işlem yoktur: Gönder, Kabul, Siparişe, Revize, Kayıp, İptal, Sil ve Yeni teklif prototipteki yerinde, KAPALI çizilir ("Henüz açık değil"); Takvim görünümü de.
 * KVKK: arama metni adrese yazılmaz (müşteri adı URL'e sızmaz) ve kayıtlı görünüme girmez; kalıbın tarayıcıda dosya üreten dışa aktarma menüsü KAPALIDIR (denetim izini atlatırdı):
 * CSV yalnız sayfa başlığındaki düğmeden, sunucu eylemiyle gelir (önce iz, iz yoksa dosya yok).
 *
 * Kalıp yuvaları (TSR-304c, prototip teklifler-mantik.js): başlık özeti (`ozetBaslik`; bu bileşen özeti `BaslikOzetiYuvasi`na yazar, sayfa başlığı oradan çizer), araç satırı sağı
 * (`aracSag`: Grupla · Önizleme), sağ önizleme paneli (`sagPanel`; liste iç genişliği >= 1008 ve tercih açıkken, satır seçimi `onSatir` ile, o durumda hızlı bakış çekmecesi kapalı)
 * ve ek görünüm sol paneli (`ekGorunumSolPanel`: Pano'da aynı Görünümler · Durumlar · Tarih rayı).
 */
export type { TarihAraligi }

export interface TeklifListesiProps {
  teklifler: readonly TeklifKaydi[]
  /** İşletme günü (`YYYY-MM-DD`), sunucudan: sunucu ve istemci aynı değeri görür. */
  bugun: string
  dil: 'tr' | 'en'
  metin: Readonly<Record<string, string>>
  kesildi: boolean
  sinir: number
  ilk: { hizli: HizliKimlik; tarih: TarihAraligi; site: boolean }
  /** Sayfanın `searchParams`'ından üretilmiş `lk-` sorgusu. */
  sorgu?: string
}

const KAPAT_GEREKCESI = 'Teklif listesi müşteri adı taşır; dışa aktarma yalnız sayfa başlığındaki sunucu eyleminden gelir (önce denetim izi yazılır), kalıbın tarayıcı menüsü izi atlatırdı.'
const KAPAT_OZET = 'Özet tablosu bu dilimde istenmedi; gruplama sol sütundaki Grupla bloğundan açılır.'
const KAPAT_BAKIS = 'Sağ önizleme paneli açıkken satır önizlemesi panelde yerleşik gösterilir; çekmece aynı kaydı ikinci kez açmasın.'

/** Sayaç kartları (prototip `KART0.teklif`): işi bekleyen en çok dört hızlı görünüm. */
const SAYACLAR = ['onay', 'cevapsiz', 'dolacak', 'siparise'] as const satisfies readonly HizliKimlik[]

/** Hızlı görünümlerin sırası (prototip 128). */
const HIZLI_SIRA = ['acik', 'suresi', 'onay', 'siparise', 'dolacak', 'cevapsiz', 'kazanilan', 'kaybedilen', 'musterisiz'] as const satisfies readonly HizliKimlik[]

function adresYaz(ek: Readonly<Record<string, string>>): void {
  try {
    const p = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(ek)) {
      if (v === '') p.delete(k)
      else p.set(k, v)
    }
    const qs = p.toString()
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${qs === '' ? '' : `?${qs}`}${window.location.hash}`)
  } catch {
    // Adres yazılamıyorsa durum yalnız bellekte kalır.
  }
}

/** Adresteki Teklifler parametreleri (geri tuşu ve kayıtlı görünüm açılışı). `grup`: kalıbın gruplama parametresi (`lk-g`) dolu mu. */
function adrestenOku(): { hizli: HizliKimlik; tarih: TarihAraligi; site: boolean; grup: boolean } {
  const p = new URLSearchParams(window.location.search)
  const t = p.get('tarih')
  return { hizli: hizliCoz(p.get('hz') ?? undefined), tarih: t === '7' || t === '30' ? t : '', site: p.get('kaynak') === 'site', grup: (p.get('lk-g') ?? '') !== '' }
}

/** İlk gruplama: sayfa sorgusunda `lk-g` yoksa varsayılan açık (durum); varsa kullanıcının seçimi (boş değer = gruplama yok). */
function ilkGrup(sorgu: string | undefined): boolean {
  const g = (sorgu ?? '').split('&').find((p) => p.startsWith('lk-g='))
  return g === undefined ? true : g.length > 'lk-g='.length
}

/** Liste kalıbı adresi yalnız `popstate`'te yeniden okur (kayıtlı görünüm açılışıyla aynı yol): adres yazıldıktan sonra kalıba "adres değişti" haberi. */
function adresDegistiBildir(): void {
  try {
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }))
  } catch {
    // Olay gönderilemiyorsa liste yeni adresi bir sonraki gezinmede okur.
  }
}

const yuzdeYazisi = (v: number, yerel: string): string => `%${v.toLocaleString(yerel, { maximumFractionDigits: 1 })}`

/** Kayıtlı görünüm deposu (DS `ListToolbar.gorunumKayit`): aynı depoyu araç çubuğundaki "Görünümü kaydet" yazar; değişince `vh-gorunum` olayı gelir. */
const kayitliAbone = (f: () => void): (() => void) => {
  window.addEventListener('vh-gorunum', f)
  return () => window.removeEventListener('vh-gorunum', f)
}

export function TeklifListesi({ teklifler, bugun, dil, metin, kesildi, sinir, ilk, sorgu }: TeklifListesiProps) {
  const M = (a: string): string => metin[a] ?? ''
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  const [hizli, setHizli] = useState<HizliKimlik>(ilk.hizli)
  const [tarih, setTarih] = useState<TarihAraligi>(ilk.tarih)
  const [site, setSite] = useState(ilk.site)
  const [grup, setGrup] = useState(() => ilkGrup(sorgu))
  const [durumKodu, setDurumKodu] = useState('')
  const [secilen, setSecilen] = useState<string | null>(null)
  const baglam = { M, dil, bugun } as const
  const acikDegil = M('pu.henuz-acik-degil')

  useEffect(() => {
    const f = (): void => {
      const a = adrestenOku()
      setHizli(a.hizli)
      setTarih(a.tarih)
      setSite(a.site)
      setGrup(a.grup)
    }
    window.addEventListener('popstate', f)
    return () => window.removeEventListener('popstate', f)
  }, [])

  const hamKayitli = useSyncExternalStore(kayitliAbone, () => ListToolbar.gorunumKayit.ham(null), () => '[]')
  const kayitli = ListToolbar.gorunumKayit.coz(hamKayitli)

  // CSV düğmesi (sayfa başlığında) tıklanırken bu durumu okur: dosya ekranda süzülen kümeyi taşır. Arama metni yalnız bellekte kalır (adrese yazılmaz).
  const yuva = useEkranSuzgeciYuvasi()
  useEffect(() => {
    yuva?.yazGorunum({ hizli, tarih, site })
  }, [yuva, hizli, tarih, site])
  // Liste durumu (arama metni bellekte, adrese/depoya yazılmaz): CSV yuvasına ve Pano'nun durum süzgecine. Durum KODU (taslak, kabul...) kişisel veri değildir.
  const listeIzle = useCallback(
    (d: Pick<ListeDurumu, 'arama' | 'suzgec'>): void => {
      yuva?.yazListe({ suzgec: d.suzgec, q: d.arama })
      setDurumKodu(d.suzgec['durum'] ?? '')
    },
    [yuva],
  )

  // Sağ önizleme paneli kararı (prototip `ONZ`, `yerOk`): liste kabının iç genişliği yeterli, tercih açık ve görünüm tablo. Tercih yerel depoda, kiracı kapsamlı anahtarla (yalnız '1' / '0').
  const [kok, setKok] = useState<HTMLDivElement | null>(null)
  const genislik = useIcGenislik(kok)
  const kapsam = useContext(DepoKapsamiBaglam)
  const tercih = useSyncExternalStore(onizlemeTercihiAbone, () => onizlemeTercihiOku(kapsam), () => null)
  const [gorunumDeposu] = useState(gorunumDeposuKur)
  const tabloGorunumu = useSyncExternalStore(gorunumDeposu.abone, gorunumDeposu.oku, () => true)
  const onizlemeBasili = onizlemeTercihiEtkin(genislik, tercih)
  const panelAktif = tabloGorunumu && onizlemeAcikMi(genislik, tercih)

  const tarihUyar = (t: TeklifKaydi): boolean => tarihUyarKaydi(t, tarih, bugun)
  // Hızlı görünüm sayıları seçili süzgeçlere (tarih, kaynak) uyar; sayı = o görünüme basınca çıkacak satır (prototip `taban`).
  const taban = teklifler.filter((t) => (!site || siteKaynagiMi(t.kaynak)) && tarihUyar(t))
  const sayilar = hizliSayilari(taban, bugun)
  const liste = taban.filter((t) => hizliUyar(hizli, t, bugun))
  const suzgecVar = hizli !== '' || tarih !== '' || site
  // Pano ve başlık özeti listenin durum süzgecini de uygular (prototip: tek `st.durum`); tablo süzgeci kalıpta, durum kodu `listeIzle` ile gelir.
  const suzulen = durumKodu === '' ? liste : liste.filter((t) => t.durum === durumKodu)
  const secilenKayit = secilen === null ? undefined : liste.find((t) => t.id === secilen)

  const hizliSec = (k: HizliKimlik): void => {
    const yeni = hizli === k ? '' : k
    setHizli(yeni)
    adresYaz({ hz: yeni })
  }
  const tarihSec = (t: TarihAraligi): void => {
    setTarih(t)
    adresYaz({ tarih: t })
  }
  const siteKaldir = (): void => {
    setSite(false)
    adresYaz({ kaynak: '' })
  }
  const temizle = (): void => {
    setHizli('')
    setTarih('')
    setSite(false)
    adresYaz({ hz: '', tarih: '', kaynak: '' })
  }

  // Grupla düğmesi (prototip `vh-tk-grup`): gruplama kalıpta adres parametresidir (`lk-g`); adres yazılır ve kalıba haber verilir (kayıtlı görünüm açılışıyla aynı yol).
  const grupDegistir = (): void => {
    const yeni = !grup
    setGrup(yeni)
    adresYaz({ 'lk-g': yeni ? 'durum' : '', 'lk-p': '' })
    adresDegistiBildir()
  }
  // Pano'daki Durumlar bloğu tablodaki durum süzgeciyle AYNI süzgeçtir: adres yazılır (`lk-s-durum`) ve kalıba haber verilir. Adreste `lk-g` yoksa varsayılan gruplama korunur.
  const durumSec = (kod: string): void => {
    const gVar = new URLSearchParams(window.location.search).has('lk-g')
    adresYaz({ 'lk-s-durum': kod, 'lk-p': '', ...(grup && !gVar ? { 'lk-g': 'durum' } : {}) })
    adresDegistiBildir()
  }
  const onizlemeDegistir = (): void => onizlemeTercihiYaz(kapsam, !onizlemeBasili)

  // Başlık özeti (prototip `PANO.ozet` → PanelShell `baslik-ek`): açık · kazanma · süresi dolacak · cevapsız; öğeler hızlı görünümü açar/kapar. Ortalama kâr bu dilimde yok (maliyet okunmuyor).
  const ozetSayilari = hizliSayilari(suzulen, bugun)
  const kazanma = kazanmaOrani(suzulen)
  const acikToplam = paraToplami(suzulen.filter((t) => ACIK_DURUMLAR.includes(t.durum)))
  const acikToplamYazisi = acikToplam === null ? '' : tutarYazisi(acikToplam.toplam, acikToplam.para, yerel)
  const ozetOgeleri = (): PanoOzetOge[] => [
    { ad: M('tk.hz-acik'), deger: `${acikSayisi(suzulen)}${acikToplamYazisi === '' ? '' : ` · ${acikToplamYazisi}`}`, onClick: () => hizliSec('acik'), secili: hizli === 'acik' },
    { ad: M('so.s-kazanma'), deger: kazanma === null ? '—' : yuzdeYazisi(kazanma, yerel), ipucu: M('so.kisi-alt') },
    { ad: M('tk.hz-dolacak'), deger: String(ozetSayilari.dolacak), uyari: ozetSayilari.dolacak > 0, onClick: () => hizliSec('dolacak'), secili: hizli === 'dolacak' },
    { ad: M('tk.hz-cevapsiz'), deger: String(ozetSayilari.cevapsiz), uyari: ozetSayilari.cevapsiz > 0, onClick: () => hizliSec('cevapsiz'), secili: hizli === 'cevapsiz', ipucu: doldur(M('tk.pano-cevapsiz-ipucu'), { n: CEVAP_GUN }) },
  ]
  const ozetYuvasi = useBaslikOzetiYuvasi()
  // Her çizimde en güncel öğeler yazılır (öğelerin tıklama işleyicileri o anki hızlı görünüme bağlıdır; bayat işleyici kalmasın). Yazım dış depoya yapılır, bu bileşeni yeniden çizmez.
  useEffect(() => {
    ozetYuvasi?.yaz(ozetOgeleri())
  })
  // Liste kalkınca (okuma hatası, sayfa değişimi) başlıkta eski özet kalmasın.
  useEffect(() => () => ozetYuvasi?.yaz([]), [ozetYuvasi])

  const tamToplam = (kimlik: HizliKimlik): string | null => {
    const t = paraToplami(taban.filter((x) => hizliUyar(kimlik, x, bugun)))
    return t === null ? null : tutarYazisi(t.toplam, t.para, yerel)
  }
  const hizliAd = (id: Exclude<HizliKimlik, ''>): string => M(`tk.hz-${id}`)

  const bosMetin = teklifler.length === 0 ? M('tkl.bos') : M('tk.liste-bos-suzgec')

  // Durum payı çubuğu (prototip html 18): görünen listenin açık durumlarının tutar payı.
  const pay = durumPayi(liste, panoSutunlari(liste).acik).map((p) => ({ id: p.durum, oran: p.oran, ipucu: `${M(durumAnahtari(p.durum))} ${tutarYazisi(p.toplam, p.para, yerel)}` }))
  // Gruplama varsayılan olarak duruma göredir (prototip `vh-tk-grup` varsayılan açık); adreste `lk-g` varsa kullanıcının seçimi geçerlidir.
  const grupluSorgu = (sorgu ?? '').split('&').some((p) => p.startsWith('lk-g=')) ? sorgu : ['lk-g=durum', ...(sorgu === undefined || sorgu === '' ? [] : [sorgu])].join('&')

  /**
   * Sol ray (prototip teklifler-mantik.js 150-156): Görünümler (hızlı görünümler + ★ kayıtlı), Durumlar (renk noktalı, "Bütün durumlar"), Tarih (7 · 30 · Tümü haplar); kalıbın
   * öteki blokları (Grupla) sonra gelir. Arka ucu olmayan hızlı görünüm kapalı düğmedir ("Henüz açık değil").
   */
  const gorunumler: FilterRailBlok = {
    id: 'gorunum',
    baslik: M('tk.tt-gorunumler'),
    ogeler: [
      { id: 'tum', ad: M('tk.hz-tumu'), n: taban.length, secili: hizli === '', onClick: () => hizliSec('') },
      ...HIZLI_SIRA.filter((id) => id !== 'musterisiz' || sayilar.musterisiz > 0 || hizli === 'musterisiz').map((id) =>
        HIZLI_KAPALI.includes(id) ? { id, ad: hizliAd(id), disabled: true, ipucu: acikDegil } : { id, ad: hizliAd(id), n: sayilar[id], secili: hizli === id, onClick: () => hizliSec(id) },
      ),
      ...kayitli.map((g) => ({
        id: `k:${g.id}`,
        ad: `★ ${g.ad}`,
        secili: ListToolbar.gorunumKayit.sorgu() === g.q,
        onClick: () => ListToolbar.gorunumKayit.ac(g),
        sil: { etiket: `${M('lt.gorunum-sil')}: ${g.ad}`, onClick: () => ListToolbar.gorunumKayit.sil(g.id) },
      })),
    ],
  }
  const tarihBlogu: FilterRailBlok = {
    id: 'tarih',
    baslik: M('tk.tt-tarih'),
    haplar: [
      { id: '7', ad: M('tk.tt-t7'), secili: tarih === '7', onClick: () => tarihSec('7') },
      { id: '30', ad: M('tk.tt-t30'), secili: tarih === '30', onClick: () => tarihSec('30') },
      { id: 'tum', ad: M('tk.tt-ttum'), secili: tarih === '', onClick: () => tarihSec('') },
    ],
  }

  /**
   * Ek görünüm (Pano) sol rayı (prototip 182: "Tablo, Kart ve Pano aynı süzgeç sütunu"; kalıp yuvası `ekGorunumSolPanel`): Görünümler · Durumlar · Tarih, tablodakiyle AYNI bloklar ve aynı süzgeç durumu.
   * Durumlar sayıları hızlı görünüm ve tarih süzgecine uyan listeden gelir (Pano'ya giren küme); basınca tablodaki durum süzgeci de değişir (`durumSec`). Sorumlu, Proje türü ve Kâr
   * bu dilimde okunmadığından (veri yok) blok olarak çizilmez.
   */
  const panoDurumBlogu: FilterRailBlok = {
    id: 'durum',
    baslik: M('tk.tt-durumlar'),
    ogeler: [
      { id: 'hepsi', ad: M('pj.tum-durumlar'), n: liste.length, secili: durumKodu === '', onClick: () => durumSec('') },
      ...LISTE_DURUMLARI.map((kod) => ({ id: kod, ad: M(durumAnahtari(kod)), nokta: kod, n: liste.filter((t) => t.durum === kod).length, secili: durumKodu === kod, onClick: () => durumSec(durumKodu === kod ? '' : kod) })),
    ],
  }

  const rayDuzeni = (varsayilan: FilterRailBlok[]): FilterRailBlok[] => {
    const durum = varsayilan.find((b) => b.id === 'durum')
    const oteki = varsayilan.filter((b) => b.id !== 'durum')
    // Kalıp durum bloğu "Hepsi" + LISTE_DURUMLARI sırasıyla gelir; sayı uyuşursa her duruma renk noktası verilir (prototip `nokta: d`).
    const durumBlogu: FilterRailBlok[] =
      durum === undefined || durum.ogeler === undefined
        ? []
        : [
            {
              ...durum,
              ogeler: durum.ogeler.map((o, i) => {
                if (i === 0) return { ...o, ad: M('pj.tum-durumlar') }
                const kod = durum.ogeler?.length === LISTE_DURUMLARI.length + 1 ? LISTE_DURUMLARI[i - 1] : undefined
                return kod === undefined ? o : { ...o, nokta: kod }
              }),
            },
          ]
    return [gorunumler, ...durumBlogu, tarihBlogu, ...oteki]
  }

  return (
    <div ref={setKok} data-teklif-listesi="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
      {kesildi ? <p role="status">{doldur(M('tkl.kesildi'), { n: sinir })}</p> : null}

      {suzgecVar ? (
        <div data-liste-cipler="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          {site ? (
            <Chip secili onClick={siteKaldir} aria-label={`${M('tkl.cip-kaldir')}: ${M('tkl.kaynak')} ${M('tkl.kaynak-site')}`}>
              {`${M('tkl.kaynak')}: ${M('tkl.kaynak-site')} ×`}
            </Chip>
          ) : null}
          <Button tur="baglanti" onClick={temizle}>
            {M('bl.suzgec-temizle')}
          </Button>
        </div>
      ) : null}

      {pay.length > 0 ? <PanoOzet pay={pay} payAd={M('tk.pano-pay')} /> : null}

      <div data-liste-sayac="" role="group" aria-label={M('tkl.sayac-grup')} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, var(--kolon-mini)), 1fr))', gap: 'var(--bosluk-12)' }}>
        {SAYACLAR.map((id) => {
          const kapali = HIZLI_KAPALI.includes(id)
          const toplam = kapali ? null : tamToplam(id)
          const alt = kapali ? acikDegil : sayilar[id] === 0 ? M('tkl.sayac-yok') : toplam === null ? '' : doldur(M('tkl.sayac-toplam'), { t: toplam })
          return (
            <button
              key={id}
              type="button"
              data-sayac={id}
              aria-pressed={kapali ? undefined : hizli === id}
              disabled={kapali}
              title={kapali ? acikDegil : undefined}
              onClick={kapali ? undefined : () => hizliSec(id)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 'var(--bosluk-2)',
                minHeight: 'var(--hedef-min)',
                padding: 'var(--bosluk-12) var(--bosluk-16)',
                border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
                borderRadius: 'var(--radius-kart)',
                background: 'hsl(var(--surface-card))',
                font: 'inherit',
                color: kapali ? 'hsl(var(--text-muted))' : 'inherit',
                textAlign: 'left',
                cursor: kapali ? 'default' : 'pointer',
                boxShadow: hizli === id ? 'inset 0 0 0 1px hsl(var(--primary-navy))' : undefined,
              }}
            >
              <b style={{ fontSize: 'var(--size-h2)', fontVariantNumeric: 'tabular-nums' }}>{kapali ? '—' : sayilar[id]}</b>
              <span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600 }}>{hizliAd(id)}</span>
              <span style={{ fontSize: 'var(--size-caption)' }}>{alt}</span>
            </button>
          )
        })}
      </div>

      <IstemciListe<TeklifKaydi>
        ad="teklifler"
        etiket={M('pn.teklifler')}
        sutunAnahtar="vh-teklifler"
        sutunlar={teklifSutunlari(baglam)}
        kayitlar={liste}
        kimlik={(t) => t.id}
        metin={metin}
        dil={dil}
        sorgu={grupluSorgu}
        varsayilanSira={{ id: 'tarih', yon: 'azalan' }}
        ilkYon="azalan"
        suzgecSutunlari={['durum']}
        aramaMetni={(t) => aramaMetni(t, M)}
        aramaYerTutucu={M('tkl.ara')}
        // Araç satırındaki "Durum ▾" açılırı (prototip `suzgecler: [durumSec]`): sol rayın Durumlar bloğuyla AYNI süzgeç durumu; ilk seçenek "Bütün durumlar", sayısız.
        aracSuzgecAyarlari={[{ sutun: 'durum', baslik: M('pj.durum'), hepsi: () => M('pj.tum-durumlar'), oge: (ad) => ad }]}
        aramaAdreste={false}
        durumIzle={listeIzle}
        bos={M('tkl.bos')}
        bosSuzgec={M('tk.liste-bos-suzgec')}
        bosSecimli={() => (teklifler.length > 0 ? M('tk.liste-bos-suzgec') : undefined)}
        bosEylem={suzgecVar ? { ad: M('bl.suzgec-temizle'), onClick: temizle, tur: 'cerceveli' } : undefined}
        // Sağ panel açıkken "Aç" satırı panelde gösterir (hızlı bakış çekmecesi kapalıdır); satıra basınca da `onSatir` aynı seçimi yapar.
        satirEylemleri={(t) => satirEylemleri(t, M).map((e) => (panelAktif && e.bakisAc === true ? { ...e, bakisAc: false, onClick: () => setSecilen(t.id) } : e))}
        onSatir={panelAktif ? (t) => setSecilen(t.id) : undefined}
        numaraMenusu
        satirDurumu={(t) => ({ soluk: t.durum === 'kayip' || t.durum === 'suresi_doldu' || t.durum === 'iptal', vurgu: gecikmeYazisi(t, baglam) === null ? undefined : 'gecikti' })}
        topluEylemler={[{ ad: M('tk.sil'), onClick: () => undefined, disabled: true, tehlike: true }]}
        kapat={panelAktif ? { disaAktar: KAPAT_GEREKCESI, ozet: KAPAT_OZET, bakis: KAPAT_BAKIS } :{ disaAktar: KAPAT_GEREKCESI, ozet: KAPAT_OZET }}
        aracSag={<TeklifAracSag M={M} depo={gorunumDeposu} grup={grup} onGrup={grupDegistir} onizleme={onizlemeBasili} onOnizleme={onizlemeDegistir} />}
        sagPanel={panelAktif ? <OnizlemePaneli kayit={secilenKayit} baglam={baglam} metin={metin} /> : undefined}
        ekGorunumSolPanel={<FilterRail bloklar={[gorunumler, panoDurumBlogu, tarihBlogu]} etiket={M('lk.suzgec')} />}
        bakis={(t) => teklifBakisi(t, baglam)}
        suzgecBlokDuzeni={rayDuzeni}
        // Özet yazısı durum şeridindedir (prototip `sayi-metin`: PanelShell durum çubuğu); telefonda sayfa başlığının altında (prototip PanelShell `durum`).
        durumMetni={doldur(M('tk.ozet'), { n: teklifler.length, a: acikSayisi(teklifler), b: liste.length })}
        durumYeri="baslik"
        // Liste · Pano · Takvim, Tablo · Kart ile AYNI seçicide (prototip tek görünüm anahtarı). Takvim canlı veriyle kurulmadı: yerinde durur, seçilemez.
        ekGorunumler={[
          { id: 'pano', ad: M('tk.gor-pano') },
          { id: 'takvim', ad: `${M('tkl.gor-takvim')} · ${acikDegil}`, kapali: true },
        ]}
        govdeYerine={(kip) => (kip === 'pano' ? <TeklifPanosu {...baglam} metin={metin} teklifler={suzulen} bos={bosMetin} /> : null)}
      />
    </div>
  )
}
