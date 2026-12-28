'use client'

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Button } from '@/components/ds/button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CheckboxField, FileField, TextField } from '@/components/ds/form'
import { Card, VerdictBox } from '@/components/ds/surface'
import type { Dil } from '@/lib/dil'
import { bugunIso, paraYaz, tarihYaz, type TeklifParaBirimi } from '@/lib/teklif/onay/bicim'
import type { EylemSonucu, TeklifOnayEylemleri } from '@/lib/teklif/onay/eylemler'
import { teklifOnayMetni, type TeklifOnayMetni } from './metin'

/**
 * Müşteri teklif onay KARAR SÜTUNU (v3, STS-148; şartname TO3-10..TO3-26; prototip `TeklifOnay.dc.html` T:21-34). İstemci adasıdır (kural 4):
 * kabul formu, kod adımı, mesaj, değişiklik isteği, ret ve imzalı yükleme durumu burada tutulur; ne yazılacağı (süre, kabul özeti, kapalı
 * gerekçesi, mesaj satırları) SUNUCUDA hesaplanıp düz değer olarak gelir. Ödeme planı, ekler ve iletişim durumsuzdur: sunucudan hazır düğüm olarak
 * (`planKarti`, `eklerKarti`, `iletisim`) gelir ve istemci paketine girmez. Bu dosya `@/i18n`'i içe almaz (INV-YENI-SITE-SOZLUK-3).
 *
 * Yapı (T:21-34): tek `aside` (yapışkan, dikey, aralık 16). İlk Card özet + kabul düğmesi / formu + kabul ya da kapalı kutu + güncel sürüm +
 * Yazdır; ardından ayrı Card'lar: ödeme planı, ekler, mesajlar, istek + ret (TEK kart), imzalı yükleme; en sonda iletişim.
 *
 * ⛔ UÇLAR YOK: `ucAcik` kapalıyken (ONAY_UCLARI_ACIK) kod gönderme, kabul, mesaj, istek, ret ve dosya seçme düğmeleri "Gönderim henüz açık değil"
 * der (role=status) ve HİÇBİR ağ çağrısı yapılmaz; sahte başarı yoktur. Alan doğrulamaları (ad boş, iki onay işaretsiz, istek boş, ret nedeni boş)
 * bayraktan bağımsız çalışır. `ucAcik` açık olsa bile `eylemler` verilmemişse kutu kapalı davranır (sessiz başarısızlık yok).
 * ÖNİZLEME KODU YOK (TO3-16): kod hiçbir koşulda ekrana yazılmaz; `kodGonder` sonucu kodu taşımaz.
 */

export interface KararSutunuProps {
  metin: TeklifOnayMetni
  dil: Dil
  /** "Teklif · {no}". */
  kimlik: string
  genelAd: string
  /** Biçimlenmiş genel toplam ("14.976,58 ₺"). */
  genel: string
  /** Müşterinin gördüğü belge sürüm damgası ve KDV HARİÇ toplam: kabul, istek ve ret çağrısıyla sunucuya gider (eylemler.ts). */
  surum: string
  gorulenToplam: number
  /** Belge para birimi (sunucudan gelen güncel toplam uyarısı bu birimle yazılır). */
  paraBirimi: TeklifParaBirimi
  /** Geçerlilik metni; boş ise satır çizilmez (kabul edilmiş ya da tarih yok). */
  gecerlilik: string
  /** Süre uyarısı: geçerlilik satırı uyarı renginde (kalan gün ≤ 3 ya da süre dolmuş). */
  uyari: boolean
  /** Müşteri işlem yapabilir (gönderilmiş, süresi dolmamış). */
  islem: boolean
  /** Kabul özeti ("{ad} · {tarih}. ..." + kopya cümlesi); null = kabul edilmemiş. */
  kabulOzeti: string | null
  /** Kapalı kutu (işlem almıyor / eski sürüm); null = kapalı değil. */
  kapali: { baslik: string; alt: string } | null
  /** Eski sürümün güncel sürüm adresi (site içi); yoksa null. */
  yeniSurumAdres: string | null
  /** Tüketici onayları çizilsin mi (alıcı tüketici VE satış kipi açık). */
  tuketiciOnayi: boolean
  yasalAdresler: { onBilgi: string | null; mesafeli: string | null }
  imzaliDosyaAdi: string | null
  /** Mesaj geçmişi: `kim` = "{Satıcı|Siz} · {tarih}" (sunucuda biçimlenir). */
  mesajlar: ReadonlyArray<{ kim: string; metin: string }>
  /** Ödeme planı ve ekler kartları (veri yoksa null: kart çizilmez, TO3-21/22). */
  planKarti: ReactNode
  eklerKarti: ReactNode
  /** İletişim bölümü (üç alan da boşsa null: bölüm çizilmez, TO3-26). */
  iletisim: ReactNode
  ucAcik: boolean
  eylemler?: TeklifOnayEylemleri | undefined
}

type Bildirim = { yer: 'kabul' | 'istek' | 'dosya' | 'mesaj'; tur: 'kapali' | 'ag' | 'genel' } | null
type RetHatasi = 'istek' | 'ret' | null
type KodHatasi = 'yanlis' | 'sure' | null

/** Mesaj uzunluk sınırı (prototip `portalMesaj`: 2000 karakter). */
const MESAJ_EN_UZUN = 2000

const DIKEY = (aralik: string): CSSProperties => ({ display: 'flex', flexDirection: 'column', gap: aralik })
const SATIR: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }
const NOT: CSSProperties = { margin: 0, fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }
const HATA: CSSProperties = { margin: 0, fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--status-danger))' }

/**
 * Yazdır / PDF: bağlantı belirteci (`k`) yazdırma başlığında ve PDF'te adres olarak çıkmasın diye `beforeprint`te adresten düşer,
 * `afterprint`te geri konur (Ctrl+P dahil; sayfa aynı adreste kalır, yenileme çalışır). Başka sorgu ve parça korunur.
 */
function yazdir() {
  window.print()
}

/**
 * Karar sütunu belgeyle YAN YANA durur mu? (STS-152) Kap `wrap-reverse` olduğu için dar ekranda sütun belgenin ÜSTÜNE sarılır; yapışkan sütun orada
 * kaydırırken belgenin üstüne biner. Yapışkanlık yalnız sütun belgenin SAĞINDA durduğunda (yan yana) açıktır; üst üste dizilince normal akışa döner.
 * Ölçü yoksa (genişlik 0: sunucu çıktısı, jsdom) yapışkan kalır (bugünkü görünüş). Kap boyutu değişince yeniden ölçülür.
 */
function useYanYana(kutu: { current: HTMLElement | null }): boolean {
  const [yanYana, setYanYana] = useState(true)
  useLayoutEffect(() => {
    const aside = kutu.current
    const kap = aside?.parentElement
    if (aside === null || aside === undefined || kap === null || kap === undefined) return
    const olc = () => {
      const belge = kap.firstElementChild
      if (!(belge instanceof HTMLElement) || belge === aside) return
      // YATAY konuma bakılır: yapışkan kutunun offsetTop'u kaydırmayla değişir (yenilemede tarayıcı kaydırmayı geri yükler); offsetLeft değişmez.
      if (belge.offsetWidth === 0 || aside.offsetWidth === 0) {
        setYanYana(true)
        return
      }
      setYanYana(aside.offsetLeft >= belge.offsetLeft + belge.offsetWidth)
    }
    olc()
    if (typeof ResizeObserver === 'undefined') return
    const gozlem = new ResizeObserver(olc)
    gozlem.observe(kap)
    return () => gozlem.disconnect()
  }, [kutu])
  return yanYana
}

/**
 * `k` belirtecini adresten yazdırma olaylarına bağlı düşürür/geri koyar: düğme ve Ctrl+P aynı yoldan geçer; `print()` dönüşüne güvenilmez
 * (tarayıcılar yazdırma penceresi açıkken dönebilir). Kapanışta (bileşen kalkarsa) adres geri konur ve dinleyiciler çıkarılır.
 */
function useBelirtecYazdirmadaGizle() {
  useEffect(() => {
    let ilkAdres: string | null = null
    const geriKoy = () => {
      if (ilkAdres === null) return
      window.history.replaceState(window.history.state, '', ilkAdres)
      ilkAdres = null
    }
    const once = () => {
      const ilk = new URL(window.location.href)
      if (ilkAdres !== null || !ilk.searchParams.has('k')) return
      ilkAdres = ilk.pathname + ilk.search + ilk.hash
      const temiz = new URL(ilk.href)
      temiz.searchParams.delete('k')
      window.history.replaceState(window.history.state, '', temiz.pathname + temiz.search + temiz.hash)
    }
    window.addEventListener('beforeprint', once)
    window.addEventListener('afterprint', geriKoy)
    return () => {
      window.removeEventListener('beforeprint', once)
      window.removeEventListener('afterprint', geriKoy)
      geriKoy()
    }
  }, [])
}

/** Eylemi güvenle çağırır: reddedilirse (ağ yok) `ag`; ham hata ekrana ve konsola gitmez (kural 14, KVKK). */
async function calistir<T extends { tur: string }>(is: () => Promise<T>): Promise<T | { tur: 'ag' }> {
  try {
    return await is()
  } catch {
    return { tur: 'ag' }
  }
}

export function KararSutunu(p: KararSutunuProps) {
  const { metin, dil, eylemler } = p
  useBelirtecYazdirmadaGizle()
  const M = (anahtar: string, degerler?: Readonly<Record<string, string | number>>) => teklifOnayMetni(metin, anahtar, degerler)
  const dsDil = dil === 'en' ? 'EN' : 'TR'
  const gorulen = { surum: p.surum, gorulenToplam: p.gorulenToplam }
  const servis = p.ucAcik ? eylemler : undefined
  const acik = servis !== undefined

  const kutuRef = useRef<HTMLElement | null>(null)
  const yanYana = useYanYana(kutuRef)
  const [kabulAcik, setKabulAcik] = useState(false)
  const [ad, setAd] = useState('')
  const [unvan, setUnvan] = useState('')
  const [adHata, setAdHata] = useState(false)
  const [onBilgi, setOnBilgi] = useState(false)
  const [mesafeli, setMesafeli] = useState(false)
  const [onayHata, setOnayHata] = useState(false)
  const [kodGitti, setKodGitti] = useState(false)
  const [kod, setKod] = useState('')
  const [kodHata, setKodHata] = useState<KodHatasi>(null)
  const [mesaj, setMesaj] = useState('')
  const [istek, setIstek] = useState('')
  const [istekOldu, setIstekOldu] = useState(false)
  const [ret, setRet] = useState('')
  const [retHata, setRetHata] = useState<RetHatasi>(null)
  const [bildirim, setBildirim] = useState<Bildirim>(null)
  const [kabulYerel, setKabulYerel] = useState<string | null>(null)
  /** Kabul kaydı alındı ama satıcı teyidi bekleniyor (yüksek tutar / eşik tanımsız): "kabul ettiniz" DENMEZ. */
  const [beklemede, setBeklemede] = useState(false)
  /** Sunucu 409 verdi: belge siz bakarken değişti; güncel KDV hariç toplam. */
  const [guncelToplam, setGuncelToplam] = useState<number | null>(null)
  const [reddedildi, setReddedildi] = useState(false)
  const [yukluAd, setYukluAd] = useState<string | null>(null)
  const [bekliyor, setBekliyor] = useState(false)

  const kabulOzeti = p.kabulOzeti ?? kabulYerel
  const kabulOldu = kabulOzeti !== null
  const kapali = reddedildi && !kabulOldu ? { baslik: M('mo.kapali'), alt: M('mo.kapali-alt', { d: M('bl.d-kayip') }) } : kabulOldu ? null : p.kapali
  const islemVar = p.islem && !kabulOldu && !reddedildi && !beklemede
  const imzaliAd = yukluAd ?? p.imzaliDosyaAdi

  /** Uç bağlı değilken ya da hata varsa ilgili yerde tek satır bildirim: kapalıysa role=status, hata ise role=alert. Sahte başarı yok. */
  const bildirimSatiri = (yer: 'kabul' | 'istek' | 'dosya' | 'mesaj') => {
    if (bildirim === null || bildirim.yer !== yer) return null
    if (bildirim.tur === 'kapali') {
      return (
        <p role="status" data-gonderim-kapali="" style={NOT}>
          {M('teklifOnay.gonderim-kapali')}
        </p>
      )
    }
    return (
      <p role="alert" style={HATA}>
        {M(bildirim.tur === 'ag' ? 'hesap.hata.ag' : 'hesap.hata.genel')}
      </p>
    )
  }

  /** Eylem sonucu `ag` ya da `hata` ise ilgili yerde bildirim gösterir; başarıysa true. `surum_uyusmadi` ayrı bantta gösterilir. */
  const basariliMi = (sonuc: { tur: string; guncelToplam?: number }, yer: 'kabul' | 'istek' | 'dosya'): boolean => {
    if (sonuc.tur === 'tamam') {
      setBildirim(null)
      setGuncelToplam(null)
      return true
    }
    if (sonuc.tur === 'surum_uyusmadi' && typeof sonuc.guncelToplam === 'number') {
      setBildirim(null)
      setGuncelToplam(sonuc.guncelToplam)
      return false
    }
    setBildirim({ yer, tur: sonuc.tur === 'ag' ? 'ag' : 'genel' })
    return false
  }

  /**
   * "Vazgeç" (TO3-15): formu kapatır; kod, kod hatası, ad hatası, onay hatası ve kod-gitti durumunu sıfırlar. Ad, unvan ve iki tüketici
   * onayı kutusu KORUNUR: yeniden açınca dolu gelir (prototip `kabulKapat`, Tasarım düzeltmesi 2).
   */
  function kabulKapat() {
    setKabulAcik(false)
    setAdHata(false)
    setKodGitti(false)
    setKod('')
    setKodHata(null)
    setOnayHata(false)
    setBildirim(null)
  }

  /** Kabul adımları için ortak doğrulama (ad, tüketici onayları); geçmezse hata işaretlenir ve false döner. */
  function kabulGecerliMi(): boolean {
    if (ad.trim() === '') {
      setAdHata(true)
      return false
    }
    if (p.tuketiciOnayi && !(onBilgi && mesafeli)) {
      setOnayHata(true)
      return false
    }
    return true
  }

  async function kodGonder() {
    if (bekliyor || !kabulGecerliMi()) return
    if (servis === undefined) {
      setBildirim({ yer: 'kabul', tur: 'kapali' })
      return
    }
    setBekliyor(true)
    const sonuc = await calistir<EylemSonucu>(() => servis.kodGonder())
    setBekliyor(false)
    if (basariliMi(sonuc, 'kabul')) {
      setKodGitti(true)
      setKod('')
      setKodHata(null)
    }
  }

  async function kabulEt() {
    if (bekliyor || !kabulGecerliMi()) return
    if (servis === undefined) {
      setBildirim({ yer: 'kabul', tur: 'kapali' })
      return
    }
    setBekliyor(true)
    const sonuc = await calistir(() => servis.kabulEt({ ad: ad.trim(), unvan: unvan.trim(), kod, onaylar: { onBilgi, mesafeli }, ...gorulen }))
    setBekliyor(false)
    if (sonuc.tur === 'kod_yanlis') return setKodHata('yanlis')
    if (sonuc.tur === 'kod_sure') return setKodHata('sure')
    if (sonuc.tur === 'beklemede') {
      // Kayıt alındı ama teklif kabul edilmiş SAYILMAZ: "kabul ettiniz" yazılmaz, form kapanır, bilgi kutusu çıkar.
      setBeklemede(true)
      setGuncelToplam(null)
      return kabulKapat()
    }
    if (!basariliMi(sonuc, 'kabul')) return
    const kimOldu = [ad.trim(), unvan.trim()].filter((x) => x !== '').join(' · ')
    setKabulYerel([M('mo.kabul-alt', { ad: kimOldu, tarih: tarihYaz(bugunIso(new Date())) }), M(p.tuketiciOnayi ? 'mo.kopya-tuketici' : 'mo.kopya')].join(' '))
    kabulKapat()
  }

  /** Mesaj gönderimi (TO3-23): uç yok. Boş mesajda sessiz (prototip); doluysa "kapalı" bildirimi, metin korunur, başarı yazılmaz. */
  function mesajGonder() {
    if (mesaj.trim() === '') return
    setBildirim({ yer: 'mesaj', tur: 'kapali' })
  }

  async function istekGonder() {
    if (bekliyor) return
    if (istek.trim() === '') return setRetHata('istek')
    setRetHata(null)
    if (servis === undefined) return setBildirim({ yer: 'istek', tur: 'kapali' })
    setBekliyor(true)
    const sonuc = await calistir(() => servis.istekGonder({ metin: istek.trim(), ...gorulen }))
    setBekliyor(false)
    if (basariliMi(sonuc, 'istek')) {
      setIstek('')
      setIstekOldu(true)
    }
  }

  async function reddet() {
    if (bekliyor) return
    if (ret.trim() === '') return setRetHata('ret')
    setRetHata(null)
    if (servis === undefined) return setBildirim({ yer: 'istek', tur: 'kapali' })
    setBekliyor(true)
    const sonuc = await calistir(() => servis.reddet({ neden: ret.trim(), ...gorulen }))
    setBekliyor(false)
    if (basariliMi(sonuc, 'istek')) setReddedildi(true)
  }

  async function dosyaSec(dosyalar: File[]) {
    const dosya = dosyalar[0]
    if (dosya === undefined || servis === undefined || bekliyor) return
    setBekliyor(true)
    const sonuc = await calistir(() => servis.dosyaYukle(dosya))
    setBekliyor(false)
    if (sonuc.tur === 'tamam' && 'ad' in sonuc) {
      setBildirim(null)
      setYukluAd(sonuc.ad)
      return
    }
    basariliMi(sonuc, 'dosya')
  }

  const imzaliNot = imzaliAd !== null ? M('mo.imzali-oldu', { ad: imzaliAd }) : M('mo.imzali-not')
  const yasalBaglanti = (adres: string | null, metni: string) =>
    adres === null ? (
      metni
    ) : (
      <a href={adres} target="_blank" rel="noopener noreferrer" style={{ color: 'hsl(var(--primary-navy))', textDecoration: 'underline' }}>
        {metni}
      </a>
    )

  return (
    <aside ref={kutuRef} data-onay-kutu="" style={{ ...DIKEY('var(--bosluk-16)'), flex: '1 1 var(--kolon-kart)', minWidth: 0, ...(yanYana ? { position: 'sticky', top: 'var(--bosluk-24)' } : {}) }}>
      <Card>
        <div style={DIKEY('var(--bosluk-14)')}>
          <div style={DIKEY('var(--bosluk-4)')} data-ozet="">
            <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{p.kimlik}</span>
            <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{p.genelAd}</span>
            <b style={{ fontSize: 'var(--size-h2)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{p.genel}</b>
            {p.gecerlilik !== '' ? (
              <span
                data-gecerlilik=""
                {...(p.uyari ? { 'data-uyari': '' } : {})}
                style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: p.uyari ? 'hsl(var(--action-terracotta-deep))' : 'hsl(var(--text-body))' }}
              >
                {p.gecerlilik}
              </span>
            ) : null}
          </div>

          {islemVar && !kabulAcik ? (
            <div style={DIKEY('var(--bosluk-8)')}>
              <Button tur="ana" tam onClick={() => setKabulAcik(true)}>
                {M('mo.kabul')}
              </Button>
              <p style={{ ...NOT, textWrap: 'pretty' }}>{M('mo.kabul-not')}</p>
            </div>
          ) : null}

          {guncelToplam !== null ? (
            <VerdictBox hal="sinirda" etiket={null} dil={dsDil} data-surum-uyarisi="">
              {M('teklifOnay.surum-degisti', { tutar: paraYaz(guncelToplam, p.paraBirimi, dil) })}
            </VerdictBox>
          ) : null}

          {beklemede ? (
            <VerdictBox hal="bilgi" etiket={null} dil={dsDil} data-kabul-beklemede="">
              {M('teklifOnay.kabul-beklemede')}
            </VerdictBox>
          ) : null}

          {islemVar && kabulAcik ? (
            <div style={DIKEY('var(--form-aralik)')} data-kabul-formu="">
              <TextField
                id="mo-ad"
                etiket={M('mo.ad')}
                zorunlu
                otomatik="name"
                deger={ad}
                hata={adHata ? M('mo.ad-hata') : undefined}
                onDeger={(d) => {
                  setAd(d)
                  setAdHata(false)
                }}
              />
              <TextField id="mo-unvan" etiket={M('mo.unvan')} ek={M('pu.istege')} otomatik="organization-title" deger={unvan} onDeger={setUnvan} />
              {p.tuketiciOnayi ? (
                <div data-tuketici-onay="" style={DIKEY('var(--bosluk-4)')}>
                  <CheckboxField
                    secili={onBilgi}
                    zorunlu
                    hata={onayHata}
                    onDegis={(s) => {
                      setOnBilgi(s)
                      setOnayHata(false)
                    }}
                  >
                    <span>
                      {yasalBaglanti(p.yasalAdresler.onBilgi, M('mo.on-bilgi'))}
                      {M('mo.on-bilgi-son')}
                    </span>
                  </CheckboxField>
                  <CheckboxField
                    secili={mesafeli}
                    zorunlu
                    hata={onayHata}
                    onDegis={(s) => {
                      setMesafeli(s)
                      setOnayHata(false)
                    }}
                  >
                    <span>
                      {yasalBaglanti(p.yasalAdresler.mesafeli, M('mo.mesafeli'))}
                      {M('mo.mesafeli-son')}
                    </span>
                  </CheckboxField>
                  {onayHata ? (
                    <p role="alert" style={HATA}>
                      {M('mo.onay-hata')}
                    </p>
                  ) : null}
                  <p style={NOT}>{M('mo.cayma')}</p>
                </div>
              ) : null}
              {!kodGitti ? (
                <>
                  <p style={NOT}>{M('mo.kod-not')}</p>
                  <div style={SATIR}>
                    <Button tur="ana" onClick={kodGonder} disabled={bekliyor}>
                      {M('mo.kod-gonder')}
                    </Button>
                    <Button tur="sade" onClick={kabulKapat}>
                      {M('mo.vazgec')}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <TextField
                    id="mo-kod"
                    etiket={M('mo.kod')}
                    zorunlu
                    sayisal
                    otomatik="one-time-code"
                    deger={kod}
                    hata={kodHata === null ? undefined : M(kodHata === 'yanlis' ? 'mo.kod-yanlis' : 'mo.kod-sure')}
                    aciklama={kodHata === null ? M('mo.kod-gitti') : undefined}
                    onDeger={(d) => {
                      setKod(d.replace(/\D/g, '').slice(0, 6))
                      setKodHata(null)
                    }}
                  />
                  <div style={{ display: 'flex' }}>
                    <Button tur="baglanti" onClick={kodGonder} disabled={bekliyor}>
                      {M('mo.kod-yeniden')}
                    </Button>
                  </div>
                  <div style={SATIR}>
                    <Button tur="ana" onClick={kabulEt} disabled={bekliyor}>
                      {M('mo.onayla')}
                    </Button>
                    <Button tur="sade" onClick={kabulKapat}>
                      {M('mo.vazgec')}
                    </Button>
                  </div>
                </>
              )}
              {bildirimSatiri('kabul')}
            </div>
          ) : null}

          {kabulOldu ? (
            <VerdictBox hal="yeter" etiket={M('mo.kabul-oldu')} dil={dsDil}>
              {kabulOzeti}
            </VerdictBox>
          ) : null}

          {kapali !== null ? (
            <VerdictBox hal="bilgi" etiket={kapali.baslik} dil={dsDil}>
              {kapali.alt}
            </VerdictBox>
          ) : null}
          {kapali !== null && p.yeniSurumAdres !== null ? (
            <Button tur="ana" tam href={p.yeniSurumAdres}>
              {M('mo.yeni-surum-ac')}
            </Button>
          ) : null}

          <Button tur="cerceveli" tam onClick={yazdir}>
            {M('mo.pdf')}
          </Button>
        </div>
      </Card>

      {p.planKarti}
      {p.eklerKarti}

      <Card data-mo-mesaj="">
        <div style={DIKEY('var(--bosluk-8)')}>
          <SectionHeading seviye={3} baslik={M('mo.pm')} alt={M('mo.pm-alt')} />
          {p.mesajlar.map((x, i) => (
            <div key={i} data-mesaj-satiri="" style={{ ...DIKEY('var(--bosluk-2)'), padding: 'var(--bosluk-6) 0', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
              <b style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{x.kim}</b>
              <span style={{ fontSize: 'var(--size-body)', lineHeight: 1.5, color: 'hsl(var(--text-strong))', whiteSpace: 'pre-wrap' }}>{x.metin}</span>
            </div>
          ))}
          <TextField
            id="mo-mesaj"
            etiket={M('mo.pm-yaz')}
            cokSatir
            deger={mesaj}
            onDeger={(d) => {
              setMesaj(d.slice(0, MESAJ_EN_UZUN))
              setBildirim(null)
            }}
          />
          <div style={{ display: 'flex' }}>
            <Button tur="cerceveli" onClick={mesajGonder}>
              {M('mo.gonder')}
            </Button>
          </div>
          {bildirimSatiri('mesaj')}
        </div>
      </Card>

      {islemVar ? (
        <Card data-bolum="istek">
          <div style={DIKEY('var(--bosluk-12)')}>
            <SectionHeading seviye={3} baslik={M('mo.istek')} alt={M('mo.istek-alt')} />
            {!istekOldu ? (
              <>
                <TextField
                  id="mo-istek"
                  etiket={M('mo.istek')}
                  etiketGizli
                  cokSatir
                  yerTutucu={M('mo.istek-yer')}
                  deger={istek}
                  onDeger={(d) => {
                    setIstek(d)
                    setRetHata(null)
                    setBildirim(null)
                  }}
                />
                <div style={SATIR}>
                  <Button tur="cerceveli" onClick={istekGonder} disabled={bekliyor}>
                    {M('mo.gonder')}
                  </Button>
                </div>
                <TextField
                  id="mo-ret"
                  etiket={M('mo.ret-neden')}
                  deger={ret}
                  hata={retHata === 'ret' ? M('mo.ret-bos') : undefined}
                  onDeger={(d) => {
                    setRet(d)
                    setRetHata(null)
                    setBildirim(null)
                  }}
                />
                <div style={{ display: 'flex' }}>
                  <Button tur="sade" onClick={reddet} disabled={bekliyor}>
                    {M('mo.reddet')}
                  </Button>
                </div>
                {retHata !== null ? (
                  <p role="alert" style={HATA}>
                    {M(retHata === 'istek' ? 'mo.istek-bos' : 'mo.ret-bos')}
                  </p>
                ) : null}
                {bildirimSatiri('istek')}
              </>
            ) : (
              <p role="status" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }}>
                {M('mo.istek-oldu')}
              </p>
            )}
          </div>
        </Card>
      ) : null}

      {islemVar || kabulOldu ? (
        <Card data-bolum="imzali">
          {/* Prototip her durumda aynı alanı çizer; uç yokken seçilen dosya alınmaz, "gönderim henüz açık değil" görünür. */}
          <FileField
            baslik={M('mo.imzali')}
            dugme={M('mo.dosya-sec')}
            aciklama={imzaliNot}
            cok={false}
            dosyalar={acik && imzaliAd !== null ? [imzaliAd] : []}
            onSec={acik ? dosyaSec : () => setBildirim({ yer: 'dosya', tur: 'kapali' })}
          />
          {bildirimSatiri('dosya')}
        </Card>
      ) : null}

      {p.iletisim}
    </aside>
  )
}
