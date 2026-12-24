'use client'

import { useState } from 'react'
import { Button } from '@/components/ds/button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CheckboxField, FieldLabel, FileField, TextField } from '@/components/ds/form'
import { VerdictBox } from '@/components/ds/surface'
import type { Dil } from '@/lib/dil'
import { bugunIso, paraYaz, tarihYaz, type TeklifParaBirimi } from '@/lib/teklif/onay/bicim'
import type { EylemSonucu, TeklifOnayEylemleri } from '@/lib/teklif/onay/eylemler'
import { teklifOnayMetni, type TeklifOnayMetni } from './metin'

/**
 * Müşteri teklif onay KARAR KUTUSU (STS-52, TSR-200: TO-9..TO-24). İstemci adasıdır (kural 4): kabul formu, kod adımı, değişiklik
 * isteği, ret ve imzalı yükleme durumu burada tutulur; ne yazılacağı (süre, kabul özeti, kapalı gerekçesi) SUNUCUDA hesaplanıp
 * düz değer olarak gelir. Bu dosya `@/i18n`'i içe almaz (INV-YENI-SITE-SOZLUK-3): metin `metin` prop'undan gelir.
 *
 * ⛔ UÇLAR YOK: `ucAcik` kapalıyken (ONAY_UCLARI_ACIK) kod gönderme, kabul, istek, ret ve dosya seçme düğmeleri "Gönderim henüz açık
 * değil" der ve HİÇBİR ağ çağrısı yapılmaz. Alan doğrulamaları (ad boş, iki onay işaretsiz, istek boş, ret nedeni boş) bayraktan
 * bağımsız çalışır. `ucAcik` açık olsa bile `eylemler` verilmemişse kutu kapalı davranır (sessiz başarısızlık yok).
 * ÖNİZLEME KODU YOK (TO-16): kod hiçbir koşulda ekrana yazılmaz; `kodGonder` sonucu kodu taşımaz.
 */

export interface KararKutusuProps {
  metin: TeklifOnayMetni
  dil: Dil
  /** "Teklif · {no}". */
  kimlik: string
  genelAd: string
  /** Biçimlenmiş genel toplam. */
  genel: string
  /** Müşterinin gördüğü belge sürüm damgası ve KDV HARİÇ toplam: kabul, istek ve ret çağrısıyla sunucuya gider (eylemler.ts). */
  surum: string
  gorulenToplam: number
  /** Biçimlenmiş KDV hariç toplam; kabul formunda "KDV hariç toplam" olarak gösterilir (kanıtta yazılan tutar budur). */
  haricToplam: string
  /** Belge para birimi (sunucudan gelen güncel toplam uyarısı bu birimle yazılır). */
  paraBirimi: TeklifParaBirimi
  /** Geçerlilik metni; boş ise satır çizilmez (kabul edilmiş ya da tarih yok). */
  gecerlilik: string
  /** Süre uyarısı: bant çıkar. */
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
  /** Üç satır (tel, e-posta, WhatsApp); değeri olmayan satırda `ad` ve `href` null ("—" çizilir). */
  iletisim: ReadonlyArray<{ anahtar: 'tel' | 'eposta' | 'whatsapp'; ad: string | null; href: string | null; disarida: boolean }>
  ucAcik: boolean
  eylemler?: TeklifOnayEylemleri | undefined
}

type Bildirim = { yer: 'kabul' | 'istek' | 'dosya'; tur: 'kapali' | 'ag' | 'genel' } | null
type RetHatasi = 'istek' | 'ret' | null
type KodHatasi = 'yanlis' | 'sure' | null

const BLOK_STILI = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' } as const

/**
 * Yazdır / PDF: bağlantı belirteci (`k`) yazdırma başlığında ve PDF'te adres olarak çıkmasın diye yazdırmadan ÖNCE adresten düşer,
 * sonra geri konur (yazdırma penceresi kapanınca sayfa aynı adreste kalır; yenileme çalışır). Başka sorgu ve parça korunur.
 */
function yazdir() {
  const ilk = new URL(window.location.href)
  const belirtecli = ilk.searchParams.has('k')
  if (belirtecli) {
    const temiz = new URL(ilk.href)
    temiz.searchParams.delete('k')
    window.history.replaceState(window.history.state, '', temiz.pathname + temiz.search + temiz.hash)
  }
  try {
    window.print()
  } finally {
    if (belirtecli) window.history.replaceState(window.history.state, '', ilk.pathname + ilk.search + ilk.hash)
  }
}

/** Eylemi güvenle çağırır: reddedilirse (ağ yok) `ag`; ham hata ekrana ve konsola gitmez (kural 14, KVKK). */
async function calistir<T extends { tur: string }>(is: () => Promise<T>): Promise<T | { tur: 'ag' }> {
  try {
    return await is()
  } catch {
    return { tur: 'ag' }
  }
}

export function KararKutusu(p: KararKutusuProps) {
  const { metin, dil, eylemler } = p
  const M = (anahtar: string, degerler?: Readonly<Record<string, string | number>>) => teklifOnayMetni(metin, anahtar, degerler)
  const gorulen = { surum: p.surum, gorulenToplam: p.gorulenToplam }
  const servis = p.ucAcik ? eylemler : undefined
  const acik = servis !== undefined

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

  const bildirimKutusu = (yer: 'kabul' | 'istek' | 'dosya') => {
    if (bildirim === null || bildirim.yer !== yer) return null
    const anahtar = bildirim.tur === 'kapali' ? 'teklifOnay.gonderim-kapali' : bildirim.tur === 'ag' ? 'hesap.hata.ag' : 'hesap.hata.genel'
    return (
      <VerdictBox hal="yetmez" etiket={null} dil={dil === 'en' ? 'EN' : 'TR'}>
        {M(anahtar)}
      </VerdictBox>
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
    <div data-onay-kutu="">
      <div className="to-blok">
        {p.uyari ? (
          <VerdictBox hal="sinirda" etiket={null} dil={dil === 'en' ? 'EN' : 'TR'} data-uyari-bandi="">
            {p.gecerlilik}
          </VerdictBox>
        ) : null}
        <div className="to-kart-satir">
          <span>{p.kimlik}</span>
          <span>{p.genelAd}</span>
          <b>{p.genel}</b>
          {p.gecerlilik !== '' ? <span>{p.gecerlilik}</span> : null}
        </div>

        {islemVar && !kabulAcik ? (
          <div style={BLOK_STILI}>
            <Button tur="ana" tam onClick={() => setKabulAcik(true)}>
              {M('mo.kabul')}
            </Button>
            <p className="to-not">{M('mo.kabul-not')}</p>
          </div>
        ) : null}

        {guncelToplam !== null ? (
          <VerdictBox hal="sinirda" etiket={null} dil={dil === 'en' ? 'EN' : 'TR'} data-surum-uyarisi="">
            {M('teklifOnay.surum-degisti', { tutar: paraYaz(guncelToplam, p.paraBirimi) })}
          </VerdictBox>
        ) : null}

        {beklemede ? (
          <VerdictBox hal="bilgi" etiket={null} dil={dil === 'en' ? 'EN' : 'TR'} data-kabul-beklemede="">
            {M('teklifOnay.kabul-beklemede')}
          </VerdictBox>
        ) : null}

        {islemVar && kabulAcik ? (
          <div style={BLOK_STILI} data-kabul-formu="">
            <p className="to-not" data-kdv-haric-toplam="">
              {M('teklifOnay.kdv-haric-toplam', { tutar: p.haricToplam })}
            </p>
            <TextField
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
            <TextField etiket={M('mo.unvan')} ek={M('pu.istege')} otomatik="organization-title" deger={unvan} onDeger={setUnvan} />
            {p.tuketiciOnayi ? (
              <div data-tuketici-onay="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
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
                  <p role="alert" className="to-hata">
                    {M('mo.onay-hata')}
                  </p>
                ) : null}
                <p className="to-not">{M('mo.cayma')}</p>
              </div>
            ) : null}
            {!kodGitti ? (
              <>
                <p className="to-not">{M('mo.kod-not')}</p>
                <div className="to-satir">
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
                <div>
                  <Button tur="baglanti" onClick={kodGonder} disabled={bekliyor}>
                    {M('mo.kod-yeniden')}
                  </Button>
                </div>
                <div className="to-satir">
                  <Button tur="ana" onClick={kabulEt} disabled={bekliyor}>
                    {M('mo.onayla')}
                  </Button>
                  <Button tur="sade" onClick={kabulKapat}>
                    {M('mo.vazgec')}
                  </Button>
                </div>
              </>
            )}
            {bildirimKutusu('kabul')}
          </div>
        ) : null}

        {kabulOldu ? (
          <VerdictBox hal="yeter" etiket={M('mo.kabul-oldu')} dil={dil === 'en' ? 'EN' : 'TR'}>
            {kabulOzeti}
          </VerdictBox>
        ) : null}

        {kapali !== null ? (
          <VerdictBox hal="bilgi" etiket={kapali.baslik} dil={dil === 'en' ? 'EN' : 'TR'}>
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

      {islemVar ? (
        <div className="to-blok" data-bolum="istek">
          <SectionHeading seviye={3} baslik={M('mo.istek')} alt={M('mo.istek-alt')} />
          {!istekOldu ? (
            <>
              <TextField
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
              <div>
                <Button tur="cerceveli" onClick={istekGonder} disabled={bekliyor}>
                  {M('mo.gonder')}
                </Button>
              </div>
              <TextField
                etiket={M('mo.ret-neden')}
                deger={ret}
                hata={retHata === 'ret'}
                onDeger={(d) => {
                  setRet(d)
                  setRetHata(null)
                  setBildirim(null)
                }}
              />
              <div>
                <Button tur="sade" onClick={reddet} disabled={bekliyor}>
                  {M('mo.reddet')}
                </Button>
              </div>
              {retHata !== null ? (
                <p role="alert" className="to-hata">
                  {M(retHata === 'istek' ? 'mo.istek-bos' : 'mo.ret-bos')}
                </p>
              ) : null}
              {bildirimKutusu('istek')}
            </>
          ) : (
            <p role="status" className="to-not">
              {M('mo.istek-oldu')}
            </p>
          )}
        </div>
      ) : null}

      {islemVar || kabulOldu ? (
        <div className="to-blok" data-bolum="imzali">
          {acik ? (
            <FileField baslik={M('mo.imzali')} dugme={M('mo.dosya-sec')} aciklama={imzaliNot} cok={false} dosyalar={imzaliAd === null ? [] : [imzaliAd]} onSec={dosyaSec} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-8)' }}>
              <FieldLabel>{M('mo.imzali')}</FieldLabel>
              <Button tur="cerceveli" onClick={() => setBildirim({ yer: 'dosya', tur: 'kapali' })}>
                {M('mo.dosya-sec')}
              </Button>
              <span className="to-not">{imzaliNot}</span>
            </div>
          )}
          {bildirimKutusu('dosya')}
        </div>
      ) : null}

      {/* TO-24: bölüm HER ZAMAN çizilir (eksik öğe gizlenmez, REC-425); firma ayarı olmayan satırda numara ya da e-posta uydurulmaz: "—". */}
      <div data-bolum="iletisim" style={{ display: 'flex', flexDirection: 'column' }}>
        <b>{M('mo.soru')}</b>
        {p.iletisim.map((o) => (
          <div key={o.anahtar} data-iletisim-satiri={o.anahtar}>
            {o.ad !== null && o.href !== null ? (
              <Button tur="baglanti" href={o.href} {...(o.disarida ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                {o.ad}
              </Button>
            ) : (
              <span>—</span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
