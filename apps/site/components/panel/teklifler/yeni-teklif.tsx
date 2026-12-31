'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { ProductQuickAdd } from '@/components/ds/erp/ProductQuickAdd'
import { type QuoteLine, QuoteLineTable } from '@/components/ds/erp/QuoteLineTable'
import { Segmented } from '@/components/ds/form/Segmented'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { type AlanHatasi, BOS_MUSTERI, type EkranKalemi, type EkranMusterisi, ekranHatalari, ekranHesabi, hataVar, paraBicimle, taslakIstegi } from '@/lib/panel/teklifler/belge-taslagi'
import { TASLAK_EN_COK_KALEM, type TaslakSonucu } from '@/lib/panel/teklifler/taslak-yazma'
import type { UrunAramaSonucu, UrunOnerisi } from '@/lib/panel/teklifler/urun-arama'

/**
 * Panel › Teklifler › Yeni teklif belge ekranı, İLK DİLİM (STS-169; şartname STS-130 TB-6 Müşteri/Genel, TB-7 Kalemler, TB-8 alt sekmeler; hesap EK-3 `lib/alan/belge.ts`).
 * Boş PanelTeklif (tur=teklif): müşteri alanları, hızlı ürün ekleme, kalem tablosu, toplam dökümü, Kaydet → GERÇEK taslak (`quote_manual_taslak_olustur`).
 * Eylemler DI ile gelir (sayfa sunucu eylemlerini verir, test sahtesini verir); VERİLMEZSE (ölçüm yolu) Kaydet devre dışıdır ve hiçbir çağrı yapılmaz.
 * Hatada girdi KORUNUR; alan hatası alanın altında, genel hata Kaydet'in yanında yazılır. Çift tıklama TEK çağrıdır. Bu dosya `i18n` içe almaz: metin prop olarak gelir.
 * Bu dilimde OLMAYANLAR (PR gövdesinde "fark" olarak yazılı): TB-1 kurucu kabuk ve TB-2 kayıt başlığı kartı, TB-3..5, TB-9..13; iskonto sütunu gizli (işlev 0'dan büyük iskontoyu reddeder).
 */
export type YeniTeklifEylemleri = {
  readonly urunAra: (yazi: string) => Promise<UrunAramaSonucu>
  readonly taslakAc: (girdi: unknown) => Promise<TaslakSonucu>
}

const PARALAR = ['TRY', 'USD', 'EUR'] as const
const ARAMA_GECIKMESI_MS = 250

function doldur(s: string, o: Record<string, string | number>): string {
  return Object.entries(o).reduce((t, [k, v]) => t.split(`{${k}}`).join(String(v)), s)
}

const kart = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))' } as const

export function YeniTeklif({ metin, eylemler, listeAdresi, yerel = 'tr-TR' }: { metin: Readonly<Record<string, string>>; eylemler?: YeniTeklifEylemleri; listeAdresi: string; yerel?: string }) {
  const M = (a: string): string => metin[a] ?? ''
  const [musteri, setMusteri] = useState<EkranMusterisi>(BOS_MUSTERI)
  const [kalemler, setKalemler] = useState<readonly EkranKalemi[]>([])
  const [yazi, setYazi] = useState('')
  const [oneriler, setOneriler] = useState<readonly UrunOnerisi[]>([])
  const [aramaHatasi, setAramaHatasi] = useState<string | null>(null)
  const [sekme, setSekme] = useState('kalemler')
  const [denendi, setDenendi] = useState(false)
  const [bekliyor, setBekliyor] = useState(false)
  const [sonuc, setSonuc] = useState<{ ok: true } | { ok: false; ileti: string } | null>(null)
  const sayac = useRef(0)
  const aramaNo = useRef(0)

  // Hızlı ürün ekleme: yazı değişince gecikmeli arama; eski yanıt yeni yazıyı ezmez (sıra numarası).
  useEffect(() => {
    if (eylemler === undefined) return undefined
    const q = yazi.replace(/\s*[×xX*]\s*\d+\s*$/, '').trim()
    const no = ++aramaNo.current
    if (q.length < 2) {
      setOneriler([])
      setAramaHatasi(null)
      return undefined
    }
    const t = setTimeout(() => {
      void eylemler.urunAra(q).catch(() => ({ ok: false as const, kod: 'okunamadi' as const })).then((s) => {
        if (no !== aramaNo.current) return
        if (s.ok) {
          setOneriler(s.urunler)
          setAramaHatasi(null)
        } else {
          setOneriler([])
          setAramaHatasi((s.kod === 'yetkisiz' ? metin['yen.urun-yetkisiz'] : metin['yen.urun-hata']) ?? '')
        }
      })
    }, ARAMA_GECIKMESI_MS)
    return () => clearTimeout(t)
  }, [yazi, eylemler, metin])

  const hatalar = useMemo(() => ekranHatalari(musteri, kalemler), [musteri, kalemler])
  const hesap = useMemo(() => ekranHesabi(kalemler), [kalemler])
  const para = musteri.para

  const hataMetni = (h: AlanHatasi | undefined): string | false => (h === undefined || !denendi ? false : h === 'zorunlu' ? M('yen.zorunlu') : M('yen.gecersiz'))
  const musteriYaz = (alan: keyof EkranMusterisi) => (deger: string) => {
    setMusteri((m) => ({ ...m, [alan]: deger }))
    // Ürün fiyatı kayıtta TRY'dir; para birimi değişince önceden dolan fiyatlar yanlış para koduyla kalmasın (kullanıcı yeniden yazar).
    if (alan === 'para') setKalemler((onceki) => onceki.map((k) => ({ ...k, fiyat: '' })))
    setSonuc(null)
  }

  const urunEkle = (id: string, adet: number) => {
    const u = oneriler.find((x) => x.id === id)
    if (u === undefined) return
    setKalemler((onceki) => {
      const mevcut = onceki.find((k) => k.urunId === id)
      if (mevcut !== undefined) return onceki.map((k) => (k.id === mevcut.id ? { ...k, miktar: String((Number(k.miktar) || 0) + adet) } : k))
      sayac.current += 1
      return [...onceki, { id: `k${sayac.current}`, urunId: u.id, kod: u.kod, ad: u.ad, miktar: String(adet), fiyat: u.fiyat === null || musteri.para !== 'TRY' ? '' : String(u.fiyat), kdv: String(u.kdv) }]
    })
    setYazi('')
    setOneriler([])
    setSonuc(null)
  }

  const satirlar: QuoteLine[] = kalemler.map((k) => ({
    id: k.id,
    kod: k.kod,
    ad: k.ad,
    miktar: k.miktar,
    fiyat: k.fiyat,
    kdv: k.kdv,
    isk: [0, 0, 0],
    tutar: paraBicimle(hesap.satirlar[k.id] ?? 0, para, yerel),
  }))

  const degis = (id: string, yama: Partial<QuoteLine>) => {
    setKalemler((onceki) => onceki.map((k) => (k.id === id ? { ...k, ...(yama.miktar !== undefined ? { miktar: String(yama.miktar) } : {}), ...(yama.fiyat !== undefined ? { fiyat: String(yama.fiyat) } : {}), ...(yama.kdv !== undefined ? { kdv: String(yama.kdv) } : {}) } : k)))
    setSonuc(null)
  }
  const sil = (id: string) => setKalemler((onceki) => onceki.filter((k) => k.id !== id))

  const kaydet = async () => {
    if (bekliyor || eylemler === undefined) return
    setDenendi(true)
    const istek = taslakIstegi(musteri, kalemler)
    if (istek === null || hataVar(hatalar)) {
      setSonuc({ ok: false, ileti: M('yen.hata-sayi') })
      return
    }
    setBekliyor(true)
    try {
      const s = await eylemler.taslakAc(istek)
      if (s.ok) {
        setSonuc({ ok: true })
        setMusteri(BOS_MUSTERI)
        setKalemler([])
        setDenendi(false)
      } else {
        setSonuc({ ok: false, ileti: s.kod === 'yetkisiz' ? M('yen.hata-yetkisiz') : s.kod === 'dogrulama' ? M('yen.hata-dogrulama') : s.kod === 'ag' ? M('yen.hata-ag') : M('yen.hata-kayit') })
      }
    } catch {
      setSonuc({ ok: false, ileti: M('yen.hata-ag') })
    } finally {
      setBekliyor(false)
    }
  }

  const kalemHatasi = hatalar.kalemSayisi === 'bos' ? M('yen.hata-kalem-yok') : hatalar.kalemSayisi === 'cok' ? doldur(M('yen.hata-kalem-cok'), { n: TASLAK_EN_COK_KALEM }) : null
  const satirYok = eylemler !== undefined && yazi.trim().length >= 2 && oneriler.length === 0 && aramaHatasi === null

  return (
    <div data-yeni-teklif="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
      <section data-yeni-musteri="" style={kart}>
        <SectionHeading seviye={3} baslik={M('tk.oz-genel')} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(var(--kolon-dar, 240px), 1fr))', gap: 'var(--bosluk-12)' }}>
          <TextField etiket={M('yen.musteri-ad')} deger={musteri.ad} onDeger={musteriYaz('ad')} zorunlu hata={hataMetni(hatalar.musteri.ad)} otomatik="name" />
          <TextField etiket={M('yen.musteri-eposta')} tip="email" deger={musteri.eposta} onDeger={musteriYaz('eposta')} zorunlu hata={hataMetni(hatalar.musteri.eposta)} otomatik="email" />
          <TextField etiket={M('yen.musteri-telefon')} tip="tel" deger={musteri.telefon} onDeger={musteriYaz('telefon')} zorunlu hata={hataMetni(hatalar.musteri.telefon)} otomatik="tel" />
          <SelectField etiket={M('yen.para')} secenekler={PARALAR.map((p) => ({ deger: p, ad: p }))} secili={musteri.para} onSec={musteriYaz('para')} />
        </div>
      </section>

      <Segmented
        tur="sekme"
        etiket={M('yen.sekmeler')}
        secili={sekme}
        onSec={setSekme}
        secenekler={[
          { id: 'kalemler', ad: `${M('tk.kalemler')} (${kalemler.length})` },
          { id: 'teslim', ad: M('yen.sekme-teslim') },
          { id: 'kosullar', ad: M('tk.kosullar') },
          { id: 'diger', ad: M('pn.sekme-diger') },
          { id: 'not', ad: M('tk.not') },
        ]}
      />

      {sekme !== 'kalemler' ? (
        <p role="status" data-yeni-sekme-kapali="" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
          {M('yen.sekme-kapali')}
        </p>
      ) : (
        <section data-yeni-kalemler="" style={kart}>
          <ProductQuickAdd
            etiket={M('tk.hizli')}
            yerTutucu={M('tk.hizli-ipucu')}
            deger={yazi}
            onDeger={setYazi}
            oneriler={oneriler.map((u) => ({ id: u.id, ad: u.ad, alt: [u.kod, u.marka].filter((x) => x !== '').join(' · '), ...(u.fiyat === null ? {} : { sag: paraBicimle(Math.round(u.fiyat * 100), para, yerel) }) }))}
            onSec={urunEkle}
            hata={kalemHatasi !== null && denendi}
            aciklama={aramaHatasi ?? (satirYok ? M('yen.urun-yok') : undefined)}
          />
          <QuoteLineTable satirlar={satirlar} para={para} gizli={['isk']} kademe={1} yerel={yerel} bos={M('yen.kalem-bos')} onDegis={degis} eylemler={(id) => [{ ad: M('yen.sil'), tehlike: true, onClick: () => sil(id) }]} />
          {kalemHatasi !== null && denendi ? (
            <p role="alert" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--status-danger))' }}>
              {kalemHatasi}
            </p>
          ) : null}
          <dl data-yeni-toplam="" style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 'var(--bosluk-4) var(--bosluk-24)', margin: 0, marginLeft: 'auto', minWidth: 'var(--kolon-dar, 240px)', fontSize: 'var(--size-body-small)' }}>
            <dt>{M('yen.ara-toplam')}</dt>
            <dd style={{ margin: 0, textAlign: 'right' }}>{paraBicimle(hesap.toplam.brut, para, yerel)}</dd>
            <dt>{M('tk.iskonto')}</dt>
            <dd style={{ margin: 0, textAlign: 'right' }}>{paraBicimle(hesap.toplam.iskonto, para, yerel)}</dd>
            <dt>{M('tk.net')}</dt>
            <dd style={{ margin: 0, textAlign: 'right' }}>{paraBicimle(hesap.toplam.net, para, yerel)}</dd>
            {Object.entries(hesap.toplam.kdvOran).map(([oran, tutar]) => (
              <div key={oran} style={{ display: 'contents' }}>
                <dt>{doldur(M('yen.kdv'), { oran })}</dt>
                <dd style={{ margin: 0, textAlign: 'right' }}>{paraBicimle(tutar, para, yerel)}</dd>
              </div>
            ))}
            <dt style={{ fontWeight: 700 }}>{M('tk.genel')}</dt>
            <dd style={{ margin: 0, textAlign: 'right', fontWeight: 700 }}>{paraBicimle(hesap.toplam.genel, para, yerel)}</dd>
          </dl>
          <p style={{ margin: 0, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{M('yen.iskonto-yok')}</p>
        </section>
      )}

      <div data-yeni-alt="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12)' }}>
        <Button tur="ana" disabled={eylemler === undefined || bekliyor} onClick={() => void kaydet()}>
          {bekliyor ? M('yen.kaydediliyor') : M('yen.kaydet')}
        </Button>
        <Button tur="sade" href={listeAdresi}>
          {M('tk.vazgec')}
        </Button>
        {sonuc !== null ? (
          <span role={sonuc.ok ? 'status' : 'alert'} data-yeni-sonuc="" style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: sonuc.ok ? 'hsl(var(--text-strong))' : 'hsl(var(--status-danger))' }}>
            {sonuc.ok ? M('yen.kaydedildi') : sonuc.ileti}
            {sonuc.ok ? (
              <>
                {' '}
                <a href={listeAdresi}>{M('yen.listeye-don')}</a>
              </>
            ) : null}
          </span>
        ) : null}
      </div>
    </div>
  )
}
