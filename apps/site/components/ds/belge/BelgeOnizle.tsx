'use client'

/**
 * Belge önizleme (BelgeOnizle). Veri prop'tan gelir ya da gömme kipinde (`gom`) açan sayfadan postMessage ile:
 * `useBelgePencere` / `CanliBelge` (shell/BelgePencere) ile aynı sözleşme: 'vh-belge-hazir' → 'vh-belge-veri' → 'vh-belge-boy'.
 * Yalnız açan sayfanın aynı kökenli mesajı kabul edilir. Belge stil dosyalarını basan rota alır.
 */
import React from 'react'
import { CariMutabakat, type CariMutabakatVeri } from './CariMutabakat'
import { EFatura, type EFaturaVeri } from './EFatura'
import { FiyatListesi, type FiyatListesiVeri } from './FiyatListesi'
import { FiyatTeklifiIstegi, type TeklifIstekVeri } from './FiyatTeklifiIstegi'
import { MalKabulFisi, type MalKabulVeri } from './MalKabulFisi'
import { belgeM, type BelgeMetni } from './metin'
import { Proforma, type ProformaVeri } from './Proforma'
import { SatinalmaSiparisi, type SatinalmaSiparisiVeri } from './SatinalmaSiparisi'
import { ServisIsEmri, type ServisIsEmriVeri } from './ServisIsEmri'
import { SevkIrsaliyesi, type SevkIrsaliyesiVeri } from './SevkIrsaliyesi'
import { SiparisOnayi, type SiparisOnayiVeri } from './SiparisOnayi'
import { TahsilatMakbuzu, type TahsilatVeri } from './TahsilatMakbuzu'
import { TeklifV3, type TeklifVeri } from './TeklifV3'
import { TeklifV4, type TeklifV4Veri } from './TeklifV4'
import { UygunsuzlukRaporu, type UygunsuzlukVeri } from './UygunsuzlukRaporu'

export interface BelgeOnizleProps {
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  tur?: string
  veri?: unknown
  /** Teklifin yeni (kalıp 9) görünümü. */
  surum?: 4
  /** Gömme kipi: veriyi açan sayfa gönderir. */
  gom?: boolean
  /** Açılınca bir kez yazdırır. */
  yazdir?: boolean
  /** Bağlantı yokken ya da kayıt eşitlenmeden basılan çıktı taslaktır. */
  taslak?: 'bagsiz' | 'esitlenmedi'
  onGeri?: () => void
  /**
   * Kâğıdın iki yanında bırakılan kap payı (px, her yan). Verilmezse kâğıt kabın tam genişliğine sığar (varsayılan).
   * Prototipte teklif onay sayfası sağ sütunundaki belge kutusu kâğıdı kenarlardan ~16 px içeride gösterir.
   */
  pay?: number
}

interface Icerik {
  tur: string
  veri: unknown
}

/** Nesne ya da JSON metni; diğer her şey boş sayılır. */
function veriOku(x: unknown): object | null {
  let deger = x
  if (typeof x === 'string') {
    try {
      deger = JSON.parse(x)
    } catch {
      return null
    }
  }
  return typeof deger === 'object' && deger !== null && !Array.isArray(deger) ? deger : null
}

/** Tür → belge. Veri çağıranın sözleşmesidir; biçimi bozuk veri hata sınırında yakalanır. */
function belgeCiz(tur: string, veri: object, p: BelgeOnizleProps): React.ReactElement | null {
  const ortak = { metin: p.metin, dil: p.dil }
  const v = veri as unknown
  switch (tur) {
    case 'teklif':
      return p.surum === 4 ? <TeklifV4 {...ortak} veri={v as TeklifV4Veri} /> : <TeklifV3 {...ortak} veri={v as TeklifVeri} />
    case 'siparis':
      return <SiparisOnayi {...ortak} veri={v as SiparisOnayiVeri} />
    case 'proforma':
      return <Proforma {...ortak} veri={v as ProformaVeri} />
    case 'fatura':
      return <EFatura {...ortak} veri={v as EFaturaVeri} />
    case 'irsaliye':
      return <SevkIrsaliyesi {...ortak} veri={v as SevkIrsaliyesiVeri} />
    case 'servis':
      return <ServisIsEmri {...ortak} veri={v as ServisIsEmriVeri} />
    case 'satinalma':
      return <SatinalmaSiparisi {...ortak} veri={v as SatinalmaSiparisiVeri} />
    case 'mal_kabul':
      return <MalKabulFisi {...ortak} veri={v as MalKabulVeri} />
    case 'teklif_istek':
      return <FiyatTeklifiIstegi {...ortak} veri={v as TeklifIstekVeri} />
    case 'uygunsuzluk':
      return <UygunsuzlukRaporu {...ortak} veri={v as UygunsuzlukVeri} />
    case 'tahsilat':
      return <TahsilatMakbuzu {...ortak} veri={v as TahsilatVeri} />
    case 'odeme':
      return <TahsilatMakbuzu {...ortak} veri={{ ...(v as TahsilatVeri), yon: 'odeme' }} />
    case 'mutabakat':
      return <CariMutabakat {...ortak} veri={v as CariMutabakatVeri} />
    case 'fiyat_listesi':
    case 'fiyat-listesi':
      return <FiyatListesi {...ortak} veri={v as FiyatListesiVeri} />
    default:
      return null
  }
}

/** Bozuk veriyle çizim hatası bütün sayfayı düşürmesin. */
class HataSiniri extends React.Component<{ mesaj: React.ReactNode; children: React.ReactNode }, { hata: boolean }> {
  override state = { hata: false }
  static getDerivedStateFromError() {
    return { hata: true }
  }
  override render() {
    return this.state.hata ? this.props.mesaj : this.props.children
  }
}

/** Dar pencerede A4 kâğıdı ekrana sığacak kadar küçültür (yazdırmada CSS gerçek boya döndürür). */
function sigdir(kap: HTMLElement | null, pay = 0) {
  const kagit = kap?.querySelector<HTMLElement>('.vh-bc-kagit, .pt-sayfa')
  if (!kagit) return
  kagit.style.zoom = ''
  const masa = kap?.closest<HTMLElement>('.vh-bc-masa') ?? null
  if (masa) masa.style.zoom = ''
  // Dış sayfa zaten küçültüyorsa ikinci kez küçültülmez.
  const dis = Number.parseFloat(getComputedStyle(document.documentElement).zoom || '1')
  if (dis && Math.abs(dis - 1) > 0.01) return
  // Masa varsa (prototipin doc-page'i): ölçek kâğıda değil masaya (dolgu dahil) uygulanır; kâğıt dolgusuyla birlikte küçülür.
  if (masa && masa.parentElement) {
    const stil = getComputedStyle(masa)
    const dolgu = (Number.parseFloat(stil.paddingLeft) || 0) + (Number.parseFloat(stil.paddingRight) || 0)
    const toplam = kagit.scrollWidth + dolgu
    // Masa başka öğelerle aynı flex satırında olabilir (teklif onay: sol kartlar): ölçü üst kabın değil, zoom temizken masanın KENDİ payıdır; ölçülemezse (0) üst kap.
    const kendi = masa.getBoundingClientRect().width
    const kullanilir = kendi > 0 ? Math.min(kendi, masa.parentElement.clientWidth || kendi) : masa.parentElement.clientWidth
    if (kullanilir > 0 && toplam > kullanilir + 1) masa.style.zoom = String(Math.max(0.3, (kullanilir - 2) / toplam))
    return
  }
  const genislik = kagit.scrollWidth
  // Kap pencereden dar olabilir (teklif onay sayfasında sağ sütuna doğrudan gömülü): daha dar olan geçer. Kap genişliği 0 ise (ölçülemedi) pencereye bakılır.
  const kapGenislik = kap?.clientWidth ?? 0
  const pencere = kapGenislik > 0 ? Math.min(document.documentElement.clientWidth || kapGenislik, kapGenislik) : document.documentElement.clientWidth
  // Pay verilmişse iki yandan pay kadar boşluk bırakılır; verilmezse eski 2 px güvenlik payı.
  const bosluk = pay > 0 ? 2 * pay : 0
  if (pencere && genislik > pencere - bosluk + 1) kagit.style.zoom = String(Math.max(0.3, (pencere - (bosluk || 2)) / genislik))
}

export function BelgeOnizle(p: BelgeOnizleProps) {
  const { metin, tur, veri, gom, yazdir, taslak, onGeri, pay } = p
  const M = belgeM(metin)
  const [gelen, setGelen] = React.useState<Icerik | null>(null)
  const kap = React.useRef<HTMLDivElement>(null)
  const yazdirildi = React.useRef(false)

  const icerik = gelen ?? (tur ? { tur, veri } : null)
  const nesne = icerik ? veriOku(icerik.veri) : null
  const belge = icerik && nesne ? belgeCiz(icerik.tur, nesne, p) : null
  const hazir = !!belge

  React.useEffect(() => {
    if (!gom) return undefined
    const dinle = (e: MessageEvent) => {
      if (e.source !== window.parent || e.origin !== window.location.origin) return
      const d = e.data as { tip?: unknown; tur?: unknown; veri?: unknown } | null
      if (d?.tip === 'vh-belge-veri' && typeof d.tur === 'string') setGelen({ tur: d.tur, veri: d.veri })
    }
    window.addEventListener('message', dinle)
    window.parent.postMessage({ tip: 'vh-belge-hazir' }, window.location.origin)
    return () => window.removeEventListener('message', dinle)
  }, [gom])

  React.useEffect(() => {
    const el = kap.current
    if (!el) return undefined
    let onceki = 0
    const olc = () => {
      sigdir(el, pay)
      if (!gom) return
      const h = Math.ceil(el.getBoundingClientRect().height)
      if (h && h !== onceki) {
        onceki = h
        window.parent.postMessage({ tip: 'vh-belge-boy', h }, window.location.origin)
      }
    }
    olc()
    window.addEventListener('resize', olc)
    const gozlemci = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(olc)
    gozlemci?.observe(el)
    // Masa (flex satırında payı değişir, ör. teklif onay sol kartlarla aynı satırda) ve üst kabı da izlenir: pencere genişleyince ölçek geri döner.
    const masa = el.closest<HTMLElement>('.vh-bc-masa')
    if (masa) {
      gozlemci?.observe(masa)
      if (masa.parentElement) gozlemci?.observe(masa.parentElement)
    }
    return () => {
      window.removeEventListener('resize', olc)
      gozlemci?.disconnect()
    }
  }, [gom, pay, icerik?.tur, icerik?.veri])

  React.useEffect(() => {
    if (!yazdir || !hazir || yazdirildi.current) return undefined
    const t = setTimeout(() => {
      // Belge hata sınırına düştüyse hata sayfası yazdırılmaz; düzgün veri gelince yeniden denenir.
      if (kap.current?.querySelector('[data-belge-hata]')) return
      yazdirildi.current = true
      window.print()
    }, 1500)
    return () => clearTimeout(t)
  }, [yazdir, hazir, icerik?.tur, icerik?.veri])

  // Gömmede veri henüz gelmemişse sayfa boş bekler.
  const yokMetni = !icerik ? (gom ? '' : M('bg.on-kayit-yok')) : !nesne ? M('bg.on-kayit-yok') : M('bg.on-tur-yok')

  return (
    <div className="vh-bc-onizle" ref={kap}>
      {taslak ? (
        <>
          <div className="vh-bc-filigran" aria-hidden="true">
            <span>{M('bg.on-filigran')}</span>
          </div>
          <p className="vh-bc-taslak-not">{M(taslak === 'bagsiz' ? 'bg.on-not-bagsiz' : 'bg.on-not-esitlenmedi')}</p>
        </>
      ) : null}
      {onGeri ? (
        <div className="vh-bc-geri">
          <button type="button" onClick={onGeri}>
            {M('bg.on-geri')}
          </button>
        </div>
      ) : null}
      {belge ? (
        <HataSiniri key={icerik!.tur + JSON.stringify(nesne)} mesaj={<p className="vh-bc-yok" data-belge-hata="">{M('bg.on-veri-bozuk')}</p>}>
          {belge}
        </HataSiniri>
      ) : yokMetni ? (
        <p className="vh-bc-yok">{yokMetni}</p>
      ) : null}
    </div>
  )
}
