'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { Panel } from '@/components/ds/surface/Panel'
import { GecisAlani } from '@/components/panel/yazma-ortak/gecis-alani'
import { hataAnahtari } from '@/components/panel/yazma-ortak/gecis-dugmesi'
import { NedenAlani } from '@/components/panel/yazma-ortak/neden-alani'
import { type KuponAlanHatalari, type KuponAlani, type KuponFormu, kuponGuncelleDogrula, kuponOlusturDogrula } from '@/lib/panel/kuponlar/kupon-girdi'
import type { KuponSonucu } from '@/lib/panel/kuponlar/yazma'
import { nedenDogrula } from '@/lib/panel/yazma-ortak/neden'
import type { AlanHatasi, IslemSonucu, YazmaHatasi } from '@/lib/panel/yazma-ortak/yazma-tipleri'

/**
 * Kupon yazma yüzeyleri (STS-115; şartname KP-2, KP-5, KP-6, KM-1..KM-3): "Yeni kupon" penceresi, kart içi "Kaydet" (tarih, kullanım sınırı, en az tutar) ve "Durdur / Etkinleştir".
 * Eylemler DI ile gelir (sayfa sunucu eylemlerini verir, test sahtesini verir); VERİLMEZSE (ölçüm yolu) her düğme çizilir ama devre dışıdır ve hiçbir çağrı yapılmaz.
 * Her yazma için NEDEN zorunludur (işlev boş nedeni reddeder). Hatada girdi KORUNUR: alan hataları alanda, genel hata pencerede gösterilir; bayat kayıtta (`eski`)
 * pencerenin ana düğmesi "Yenile" olur. Çift tıklama TEK çağrıdır. Bu dosya `i18n` içe almaz: metin prop olarak gelir.
 */
export interface KuponFormMetni {
  /** `lib/panel/yazma-ortak/metin.ts` kısa adları (neden alanı ve hata iletileri). */
  yazma: Record<string, string>
  kod: string
  tur: string
  deger: string
  baslangic: string
  bitis: string
  sinir: string
  enaz: string
  turYuzde: string
  turSabit: string
  kodNotu: string
  duzenNotu: string
  kodVar: string
  zorunlu: string
  gecersiz: string
  kaydet: string
  yeniDugme: string
  yeniBaslik: string
  durdur: string
  etkinlestir: string
  kuponKaydedildi: string
  islemKaydedildi: string
  henuzAcik: string
}

export type KuponYeniEylemi = (form: KuponFormu, neden: string) => Promise<KuponSonucu>
export type KuponGuncelleEylemi = (kuponId: string, alanlar: Record<string, string>, neden: string, beklenen: string) => Promise<IslemSonucu>
export type KuponDurdurEylemi = (kuponId: string, etkin: boolean, neden: string, beklenen: string) => Promise<IslemSonucu>

const BOS_FORM: KuponFormu = { kod: '', tur: 'percentage', deger: '', baslangic: '', bitis: '', sinir: '', enaz: '' }

function alanHatasi(metin: KuponFormMetni, h: AlanHatasi | undefined): string | false {
  return h === undefined ? false : h === 'zorunlu' ? metin.zorunlu : metin.gecersiz
}

/** Yazılmaya başlanan alanın hatasını siler (öteki alanların hatası kalır). */
function alaniTemizle(h: KuponAlanHatalari, alan: KuponAlani): KuponAlanHatalari {
  const yeni = { ...h }
  delete yeni[alan]
  return yeni
}

/** Genel hata metni (pencerenin hata satırı); `kod-var` alanın kendi hatasıdır, burada yalnız ortak kodlar. */
function genelHata(metin: KuponFormMetni, hata: YazmaHatasi | null): string | undefined {
  return hata === null ? undefined : metin.yazma[hataAnahtari(hata.kod)]
}

interface AlanlarProps {
  mod: 'yeni' | 'duzenle'
  form: KuponFormu
  degistir: (alan: KuponAlani, deger: string) => void
  hatalar: KuponAlanHatalari
  kodHatasi?: string
  metin: KuponFormMetni
  sabitTur?: string
  sabitDeger?: string
  kapali?: boolean
}

function KuponAlanlari({ mod, form, degistir, hatalar, kodHatasi, metin, sabitTur, sabitDeger, kapali = false }: AlanlarProps) {
  const e = (a: KuponAlani) => alanHatasi(metin, hatalar[a])
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-form)', gap: 'var(--form-aralik) var(--bosluk-16)', alignItems: 'start' }}>
      {mod === 'yeni' ? <TextField etiket={metin.kod} zorunlu deger={form.kod} onDeger={(v) => degistir('kod', v)} aciklama={metin.kodNotu} hata={kodHatasi ?? e('kod')} /> : null}
      {mod === 'yeni' ? (
        <SelectField
          baslik={metin.tur}
          secenekler={[
            { deger: 'percentage', ad: metin.turYuzde },
            { deger: 'fixed_amount', ad: metin.turSabit },
          ]}
          secili={form.tur}
          onSec={(v) => degistir('tur', v)}
        />
      ) : (
        <TextField etiket={metin.tur} deger={sabitTur ?? ''} disabled aciklama={metin.duzenNotu} />
      )}
      {mod === 'yeni' ? (
        <TextField etiket={metin.deger} zorunlu sayisal deger={form.deger} onDeger={(v) => degistir('deger', v)} hata={e('deger')} />
      ) : (
        <TextField etiket={metin.deger} deger={sabitDeger ?? ''} disabled />
      )}
      <TextField etiket={metin.baslangic} tip="date" deger={form.baslangic} onDeger={(v) => degistir('baslangic', v)} hata={e('baslangic')} disabled={kapali} />
      <TextField etiket={metin.bitis} tip="date" deger={form.bitis} onDeger={(v) => degistir('bitis', v)} hata={e('bitis')} disabled={kapali} />
      <TextField etiket={metin.sinir} sayisal deger={form.sinir} onDeger={(v) => degistir('sinir', v)} hata={e('sinir')} disabled={kapali} />
      <TextField etiket={metin.enaz} sayisal deger={form.enaz} onDeger={(v) => degistir('enaz', v)} hata={e('enaz')} disabled={kapali} />
    </div>
  )
}

/** Sunucunun döndürdüğü alan hatalarını (adlı) form alan hatalarına çevirir; bilinmeyen alan atılır. */
function alanlariCevir(ham: Readonly<Record<string, AlanHatasi>>): { alanlar: KuponAlanHatalari; neden: AlanHatasi | null } {
  const alanlar: KuponAlanHatalari = {}
  for (const a of ['kod', 'tur', 'deger', 'baslangic', 'bitis', 'sinir', 'enaz'] as const) {
    const h = ham[a]
    if (h !== undefined) alanlar[a] = h
  }
  return { alanlar, neden: ham['neden'] ?? null }
}

/** "+ Yeni kupon" düğmesi ve penceresi. */
export function KuponYeni({ eylem, metin, mobil = false }: { eylem?: KuponYeniEylemi; metin: KuponFormMetni; mobil?: boolean }) {
  const router = useRouter()
  const [acik, setAcik] = useState(false)
  const [form, setForm] = useState<KuponFormu>(BOS_FORM)
  const [neden, setNeden] = useState('')
  const [hatalar, setHatalar] = useState<KuponAlanHatalari>({})
  const [kodVar, setKodVar] = useState(false)
  const [nedenHata, setNedenHata] = useState<'zorunlu' | 'gecersiz' | null>(null)
  const [hata, setHata] = useState<YazmaHatasi | null>(null)
  const [bekliyor, setBekliyor] = useState(false)
  const [basari, setBasari] = useState(false)
  // Başarı satırındaki `{k}` yer tutucusu: kaydedilen kupon kodu (kırpılmış).
  const [kaydedilenKod, setKaydedilenKod] = useState('')
  // Çift tıklamanın ikinci çağrısı state güncellenmeden gelir; eşzamanlı koruma ref ile.
  const surer = useRef(false)

  const degistir = (alan: KuponAlani, deger: string) => {
    setForm((f) => ({ ...f, [alan]: deger }))
    setHatalar((h) => alaniTemizle(h, alan))
    if (alan === 'kod') setKodVar(false)
  }
  const ac = () => {
    setForm(BOS_FORM)
    setNeden('')
    setHatalar({})
    setKodVar(false)
    setNedenHata(null)
    setHata(null)
    setBasari(false)
    setAcik(true)
  }
  const kapat = () => {
    if (!surer.current) setAcik(false)
  }

  const kaydet = async () => {
    if (eylem === undefined || surer.current) return
    const dogru = kuponOlusturDogrula(form)
    const nedenSonuc = nedenDogrula(neden, { zorunlu: true })
    setHatalar(dogru.ok ? {} : dogru.alanlar)
    setNedenHata(nedenSonuc.ok ? null : nedenSonuc.hata)
    if (!dogru.ok || !nedenSonuc.ok) return
    surer.current = true
    setBekliyor(true)
    setHata(null)
    try {
      const sonuc = await eylem(form, nedenSonuc.neden ?? neden)
      if (sonuc.ok) {
        setAcik(false)
        setKaydedilenKod(form.kod.trim())
        setBasari(true)
        router.refresh()
      } else if (sonuc.hata.kod === 'kod-var') {
        setKodVar(true)
      } else {
        setHata(sonuc.hata)
        if (sonuc.hata.kod === 'dogrulama') {
          const c = alanlariCevir(sonuc.hata.alanlar)
          setHatalar(c.alanlar)
          setNedenHata(c.neden)
        }
      }
    } catch {
      // Eylem fırlatmamalı; fırlatırsa ağ hatası sayılır (girdi korunur, yeniden denenir). Ayrıntı gösterilmez.
      setHata({ kod: 'ag' })
    } finally {
      surer.current = false
      setBekliyor(false)
    }
  }

  const yazilabilir = eylem !== undefined
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', alignItems: 'flex-end' }}>
      <Button tur="ana" disabled={!yazilabilir} aria-disabled={yazilabilir ? undefined : 'true'} title={yazilabilir ? undefined : metin.henuzAcik} onClick={ac}>
        {metin.yeniDugme}
      </Button>
      {basari ? (
        <p role="status" style={{ margin: 0 }}>
          {metin.kuponKaydedildi.replace('{k}', kaydedilenKod)}
        </p>
      ) : null}
      <Panel
        acik={acik}
        mobil={mobil}
        genislik={520}
        sorma
        onKapat={kapat}
        baslik={metin.yeniBaslik}
        hata={genelHata(metin, hata)}
        eylemler={{ ana: { ad: metin.kaydet, onClick: () => void kaydet(), disabled: bekliyor }, ikincil: { ad: metin.yazma['vazgec'] ?? '', onClick: kapat } }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
          <KuponAlanlari mod="yeni" form={form} degistir={degistir} hatalar={hatalar} kodHatasi={kodVar ? metin.kodVar : undefined} metin={metin} />
          <NedenAlani id="kupon-yeni-neden" deger={neden} degistir={setNeden} zorunlu hata={nedenHata} metin={metin.yazma} />
        </div>
      </Panel>
    </div>
  )
}

export interface DuzenlenecekKupon {
  id: string
  /** Ham tür kodu ve gösterilecek tür adı / değer metni (değişmez). */
  turAdi: string
  degerMetni: string
  /** İlk form değerleri (tarihler İstanbul günü `YYYY-AA-GG`). */
  ilk: Pick<KuponFormu, 'baslangic' | 'bitis' | 'sinir' | 'enaz'>
  kullanilan: number
  /** `updated_at` HAM metni; `null` ise yazma kapalıdır. */
  guncelleme: string | null
}

type DuzenAlani = 'baslangic' | 'bitis' | 'sinir' | 'enaz'
const DUZEN_ALANLARI: readonly DuzenAlani[] = ['baslangic', 'bitis', 'sinir', 'enaz']

/** Kart içi düzenleme: tarih, kullanım sınırı, en az tutar. Tür ve değer salt okunur (işlev değiştirmez). */
export function KuponDuzenle({ kupon, eylem, metin, mobil = false }: { kupon: DuzenlenecekKupon; eylem?: KuponGuncelleEylemi; metin: KuponFormMetni; mobil?: boolean }) {
  const router = useRouter()
  const [form, setForm] = useState<KuponFormu>({ ...BOS_FORM, ...kupon.ilk })
  const [hatalar, setHatalar] = useState<KuponAlanHatalari>({})
  const [onayAcik, setOnayAcik] = useState(false)
  const [neden, setNeden] = useState('')
  const [nedenHata, setNedenHata] = useState<'zorunlu' | 'gecersiz' | null>(null)
  const [hata, setHata] = useState<YazmaHatasi | null>(null)
  const [bekliyor, setBekliyor] = useState(false)
  const [basari, setBasari] = useState(false)
  const surer = useRef(false)
  // Sunucu kaydı yenilenince (router.refresh) bileşen YENİDEN KURULMAZ (üstte `key` yok): başarı iletisi ve yazılan girdi korunur. Form, son
  // bilinen kayıttan (`taban`) ve kayıt damgasından (`damga`) ayrı izlenir; prop değişince aşağıda birleştirilir.
  const [taban, setTaban] = useState(kupon.ilk)
  const [damga, setDamga] = useState(kupon.guncelleme)
  const [kaydedilen, setKaydedilen] = useState<Partial<KuponFormu> | null>(null)

  // Yeni kayıt (render sırasında kendi durumunu uyarlama kalıbı; efekt yok): kullanıcının DOKUNMADIĞI alan yeni ilk değeri alır, dokunduğu alan korunur.
  // Dokunulmuş sayılmayan alanlar: değeri eski tabanla ya da az önce başarıyla kaydedilen değerle aynı olanlar (sunucu değeri normalleştirebilir: '99.50' -> '99.5').
  // Yazılan her alan YALNIZ yeni kayıttan farklıysa gönderilir (`degisen`): kullanıcının görmediği başkasının değişikliği, dokunulmamış alanda ezilmez.
  if (DUZEN_ALANLARI.some((a) => kupon.ilk[a] !== taban[a])) {
    setTaban(kupon.ilk)
    setForm((f) => {
      const yeni = { ...f }
      // Çakışma: sunucuda DEĞİŞMİŞ bir alanı kullanıcı da değiştirmişse sunucunun yeni değeri kazanır (kullanıcı görmediği değişikliği yeni damgayla ezmez; yeniden yazar).
      for (const a of DUZEN_ALANLARI) if (f[a] === taban[a] || kupon.ilk[a] !== taban[a] || (kaydedilen !== null && f[a] === kaydedilen[a])) yeni[a] = kupon.ilk[a]
      return yeni
    })
    setKaydedilen(null)
  }
  if (kupon.guncelleme !== damga) {
    // Kayıt damgası değişti: açık onay penceresi ve eski hata kapanır (yeni kayıt görülmeden eski taban üzerinden onaylanmaz); başarı iletisi KALIR.
    setDamga(kupon.guncelleme)
    setOnayAcik(false)
    setHata(null)
    setHatalar({})
    setNedenHata(null)
  }

  const degisen: Record<string, string> = {}
  for (const a of DUZEN_ALANLARI) if (form[a].trim() !== kupon.ilk[a].trim()) degisen[a] = form[a]
  const degisti = Object.keys(degisen).length > 0
  const yazilabilir = eylem !== undefined && kupon.guncelleme !== null

  const degistir = (alan: KuponAlani, deger: string) => {
    setForm((f) => ({ ...f, [alan]: deger }))
    setHatalar((h) => alaniTemizle(h, alan))
    setBasari(false)
  }

  const kaydetTikla = () => {
    if (!yazilabilir || surer.current) return
    const dogru = kuponGuncelleDogrula(degisen, kupon.kullanilan)
    setHatalar(dogru.ok ? {} : dogru.alanlar)
    if (!dogru.ok) return
    setNeden('')
    setNedenHata(null)
    setHata(null)
    setOnayAcik(true)
  }

  const onayla = async () => {
    if (eylem === undefined || kupon.guncelleme === null || surer.current) return
    const nedenSonuc = nedenDogrula(neden, { zorunlu: true })
    if (!nedenSonuc.ok) {
      setNedenHata(nedenSonuc.hata)
      return
    }
    surer.current = true
    setBekliyor(true)
    setNedenHata(null)
    setHata(null)
    try {
      const sonuc = await eylem(kupon.id, degisen, nedenSonuc.neden ?? neden, kupon.guncelleme)
      if (sonuc.ok) {
        setKaydedilen(degisen)
        setOnayAcik(false)
        setBasari(true)
        router.refresh()
      } else {
        setHata(sonuc.hata)
        if (sonuc.hata.kod === 'dogrulama') {
          const c = alanlariCevir(sonuc.hata.alanlar)
          setHatalar(c.alanlar)
          setNedenHata(c.neden)
          if (Object.keys(c.alanlar).length > 0) setOnayAcik(false)
        }
      }
    } catch {
      setHata({ kod: 'ag' })
    } finally {
      surer.current = false
      setBekliyor(false)
    }
  }

  const kapat = () => {
    if (!surer.current) setOnayAcik(false)
  }
  const eskiMi = hata?.kod === 'eski'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <KuponAlanlari mod="duzenle" form={form} degistir={degistir} hatalar={hatalar} metin={metin} sabitTur={kupon.turAdi} sabitDeger={kupon.degerMetni} kapali={!yazilabilir} />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
        <Button tur="ana" disabled={!yazilabilir || !degisti || bekliyor} aria-disabled={yazilabilir ? undefined : 'true'} title={yazilabilir ? undefined : metin.henuzAcik} onClick={kaydetTikla}>
          {metin.kaydet}
        </Button>
        {hata !== null && !onayAcik ? <span role="alert">{genelHata(metin, hata)}</span> : null}
        {basari ? <span role="status">{metin.islemKaydedildi}</span> : null}
      </div>
      <Panel
        acik={onayAcik}
        mobil={mobil}
        genislik={440}
        sorma
        onKapat={kapat}
        baslik={metin.kaydet}
        hata={onayAcik ? genelHata(metin, hata) : undefined}
        eylemler={{
          ana: eskiMi
            ? { ad: metin.yazma['yenile'] ?? '', onClick: () => { setHata(null); router.refresh() }, disabled: bekliyor }
            : { ad: metin.yazma['onayla'] ?? '', onClick: () => void onayla(), disabled: bekliyor },
          ikincil: { ad: metin.yazma['vazgec'] ?? '', onClick: kapat },
        }}
      >
        <NedenAlani id={`kupon-neden-${kupon.id}`} deger={neden} degistir={setNeden} zorunlu hata={nedenHata} metin={metin.yazma} />
      </Panel>
    </div>
  )
}

/** Durdur / Etkinleştir: ortak geçiş alanı (neden zorunlu, bayat kayıtta Yenile, çift tıklama tek çağrı). */
export function KuponDurdur({ kuponId, aktif, guncelleme, eylem, metin, mobil = false }: { kuponId: string; aktif: boolean; guncelleme: string | null; eylem?: KuponDurdurEylemi; metin: KuponFormMetni; mobil?: boolean }) {
  const hedef = aktif ? 'durdur' : 'etkinlestir'
  const sarmal = eylem === undefined ? undefined : (id: string, h: 'durdur' | 'etkinlestir', n: string, b: string) => eylem(id, h === 'etkinlestir', n, b)
  return (
    <GecisAlani
      secenekler={[{ hedef, acik: true }]}
      etiketler={{ durdur: metin.durdur, etkinlestir: metin.etkinlestir }}
      kayitId={kuponId}
      beklenen={guncelleme}
      eylem={sarmal}
      metin={metin.yazma}
      basariMetni={metin.islemKaydedildi}
      mobil={mobil}
    />
  )
}
