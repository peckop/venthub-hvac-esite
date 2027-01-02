'use client'

import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'

import { ProductQuickAdd } from '@/components/ds/erp/ProductQuickAdd'
import { type QuoteLine, QuoteLineTable } from '@/components/ds/erp/QuoteLineTable'
import { TextField } from '@/components/ds/form/TextField'
import { type AlanHatasi, bolumGecerliMi, type EkranKalemi, ekranHesabi, paraBicimle } from '@/lib/panel/teklifler/belge-taslagi'
import { TASLAK_EN_COK_KALEM } from '@/lib/panel/teklifler/taslak-yazma'
import type { UrunAramaSonucu, UrunOnerisi } from '@/lib/panel/teklifler/urun-arama'

import { doldur, type Metinler } from './yeni-teklif-tipler'

/**
 * Yeni teklif belge ekranı › Kalemler bölümü (şartname STS-130 TB-7; prototip `#adim-kalemler`): hızlı ürün kutusu (kesikli çerçeve + "Ürün ekle"), kalem tablosu
 * (# Ürün Stok Adet Birim fiyat İsk. % KDV % Tutar, boş durum, satır seçimi ve toplu silme) ve Ara / Genel toplam kutusu. İşaretleme prototipin DOM'unu izler
 * (`vh-belge-ekle`, `vh-belge-alt`, `vh-belge-toplam*`). Hesap `ekranHesabi` (EK-3, `lib/alan/belge.ts`). Ürün araması gecikmelidir; eski yanıt yeni yazıyı ezmez.
 * Liste fiyatı bulunamayan ürün FİYATSIZ gelir: satır "fiyat yok" uyarısı taşır, 0 yazılmaz. İskonto sütunu görünür ve yazılır; 0'dan büyük değer alan hatasıdır (kaydedilmez).
 */
const ARAMA_GECIKMESI_MS = 250

export interface KalemlerProps {
  readonly metin: Metinler
  readonly para: string
  readonly yerel: string
  readonly dar: boolean
  /** Telefon düzeninde seçili müşterinin adı (şerit için); müşteri yoksa null. */
  readonly musteriAdi?: string | null
  readonly kalemler: readonly EkranKalemi[]
  readonly hatalar: Readonly<Record<string, Readonly<Partial<Record<'miktar' | 'fiyat' | 'kdv' | 'isk' | 'teslim' | 'bolum', AlanHatasi>>>>>
  readonly kalemSayisiHatasi: 'bos' | 'cok' | null
  readonly denendi: boolean
  readonly urunAra: ((yazi: string) => Promise<UrunAramaSonucu>) | undefined
  readonly onEkle: (urun: UrunOnerisi, adet: number) => void
  readonly onDegis: (id: string, yama: Partial<Pick<EkranKalemi, 'miktar' | 'fiyat' | 'kdv' | 'isk' | 'teslim' | 'teslimYaz'>>) => void
  readonly onSil: (idler: readonly string[]) => void
  /** "Bölüm başlığı" kutusu (prototip `bolumAlan`): `acik` iken tablonun altında çizilir; yazılan ad SONRAKİ eklenen kalemlerin bölümüdür (STS-174). */
  readonly bolum: { readonly acik: boolean; readonly deger: string; readonly onDeger: (yazi: string) => void }
}

const NIL: readonly UrunOnerisi[] = []
const aramaMetni = (yazi: string): string => yazi.replace(/\s*[×xX*]\s*\d+\s*$/, '').trim()

export function YeniTeklifKalemleri(p: KalemlerProps): ReactNode {
  const { metin, para, yerel, kalemler } = p
  const M = (a: string): string => metin[a] ?? ''
  const [yazi, setYazi] = useState('')
  const [hamOneriler, setOneriler] = useState<readonly UrunOnerisi[]>([])
  const [hamHata, setAramaHatasi] = useState<string | null>(null)
  const [secili, setSecili] = useState<string[]>([])
  const aramaNo = useRef(0)
  const urunAra = p.urunAra

  // Hızlı ürün ekleme: yazı değişince gecikmeli arama; eski yanıt yeni yazıyı ezmez (sıra numarası).
  useEffect(() => {
    if (urunAra === undefined) return undefined
    const q = aramaMetni(yazi)
    const no = ++aramaNo.current
    if (q.length < 2) return undefined
    const t = setTimeout(() => {
      void urunAra(q)
        .catch(() => ({ ok: false as const, kod: 'okunamadi' as const }))
        .then((s) => {
          if (no !== aramaNo.current) return
          if (s.ok) {
            setOneriler(s.urunler)
            setAramaHatasi(null)
          } else {
            setOneriler([])
            setAramaHatasi(s.kod === 'yetkisiz' ? (metin['yen.urun-yetkisiz'] ?? '') : (metin['yen.urun-hata'] ?? ''))
          }
        })
    }, ARAMA_GECIKMESI_MS)
    return () => clearTimeout(t)
  }, [yazi, urunAra, metin])
  // Kısa yazıda (2 harften az) eski yanıt görünmez: türetilmiş değer, efektte durum sıfırlanmaz.
  const kisa = aramaMetni(yazi).length < 2
  const oneriler = kisa ? NIL : hamOneriler
  const aramaHatasi = kisa ? null : hamHata

  const hesap = useMemo(() => ekranHesabi(kalemler), [kalemler])
  // Silinen satır seçimden düşer.
  const gecerliSecili = secili.filter((id) => kalemler.some((k) => k.id === id))

  const ekle = (u: UrunOnerisi, adet: number) => {
    p.onEkle(u, adet)
    setYazi('')
    setOneriler([])
  }
  const urunSec = (id: string, adet: number) => {
    const u = oneriler.find((x) => x.id === id)
    if (u !== undefined) ekle(u, adet)
  }
  const satirYok = urunAra !== undefined && yazi.trim().length >= 2 && oneriler.length === 0 && aramaHatasi === null
  const kalemHatasi = p.kalemSayisiHatasi === 'bos' ? M('yen.hata-kalem-yok') : p.kalemSayisiHatasi === 'cok' ? doldur(M('yen.hata-kalem-cok'), { n: TASLAK_EN_COK_KALEM }) : null

  const satirlar: QuoteLine[] = kalemler.map((k) => {
    const h = p.hatalar[k.id]
    const mesajlar: string[] = []
    if (k.listeTL === null && k.fiyat.trim() === '') mesajlar.push(M('yen.fiyat-yok'))
    else if (h !== undefined && (h.miktar !== undefined || h.fiyat !== undefined || h.kdv !== undefined) && p.denendi) mesajlar.push(M('yen.satir-hata'))
    if (h?.teslim !== undefined && p.denendi) mesajlar.push(M('yen.teslim-satir-hata'))
    if (h?.bolum !== undefined && p.denendi) mesajlar.push(M('yen.bolum-hata'))
    const stok = k.stok
    return {
      id: k.id,
      kod: k.kod,
      ad: k.ad,
      miktar: k.miktar,
      fiyat: k.fiyat,
      isk: [k.isk],
      kdv: k.kdv,
      tutar: paraBicimle(hesap.satirlar[k.id] ?? 0, para, yerel),
      ...(k.bolum.trim() === '' ? {} : { bolum: k.bolum.trim() }),
      ...(k.teslim === '' ? {} : { teslim: k.teslim }),
      ...(k.teslimYaz === null ? {} : { _teslimYaz: k.teslimYaz }),
      ...(stok === null ? {} : { stok: { yazi: String(stok), uyari: stok <= 0 } }),
      ...(mesajlar.length === 0 ? {} : { bilgi: mesajlar.join(' '), bilgiUyari: true }),
      ...(h?.isk === undefined ? {} : { iskUyari: h.isk === 'iskonto' ? M('yen.iskonto-yok') : M('yen.gecersiz') }),
    }
  })

  const degis = (id: string, yama: Partial<QuoteLine>) => {
    const y: { miktar?: string; fiyat?: string; kdv?: string; isk?: string; teslim?: string; teslimYaz?: string | null } = {}
    if (yama.miktar !== undefined) y.miktar = String(yama.miktar)
    if (yama.fiyat !== undefined) y.fiyat = String(yama.fiyat)
    if (yama.kdv !== undefined) y.kdv = String(yama.kdv)
    if (yama.isk !== undefined) y.isk = String(yama.isk[0] ?? '')
    if (yama.teslim !== undefined) y.teslim = yama.teslim
    if (yama._teslimYaz !== undefined) y.teslimYaz = yama._teslimYaz
    p.onDegis(id, y)
  }
  // Teslim sütunu prototipteki gibi satırların en az birinde tarih (ya da yazılmakta olan tarih) varsa açılır; tarihi "Teslim tarihi ver" paneli yazar.
  const teslimSutunu = kalemler.some((k) => k.teslim !== '' || k.teslimYaz !== null)
  const yeniBolumHatali = p.denendi && !bolumGecerliMi(p.bolum.deger.trim())

  const t = hesap.toplam
  return (
    <section id="adim-kalemler" data-m="kalemler" data-adim="kalemler" data-kalemler="" aria-label={M('tk.kalemler')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      <div data-teklif-ekle="" data-urun-ekle-ust="" className="vh-belge-ekle">
        <div className="vh-belge-ekle-ara">
          <ProductQuickAdd
            yerTutucu={M('tk.hizli-ipucu')}
            deger={yazi}
            onDeger={setYazi}
            oneriler={oneriler.map((u) => ({ id: u.id, ad: u.ad, alt: [u.kod, u.marka].filter((x) => x !== '').join(' · '), ...(u.fiyat === null ? {} : { sag: paraBicimle(Math.round(u.fiyat * 100), 'TRY', yerel) }) }))}
            onSec={urunSec}
            pencere={{
              ad: M('tk.hizli'),
              onClick: () => {
                const ilk = oneriler[0]
                if (ilk !== undefined) ekle(ilk, 1)
              },
            }}
            hata={kalemHatasi !== null && p.denendi}
            aciklama={aramaHatasi ?? (satirYok ? M('pq.yok') : undefined)}
            metin={{ ...metin, 'pq.ara': M('tk.ara') }}
          />
        </div>
      </div>
      <QuoteLineTable
        stok
        teslim={teslimSutunu}
        satirlar={satirlar}
        para={M(`pf.p-${para}`)}
        kademe={1}
        yerel={yerel}
        mobil={p.dar}
        bos={M('tk.bos')}
        metin={metin}
        onDegis={degis}
        secili={gecerliSecili}
        onSecili={setSecili}
        toplu={[{ ad: M('yen.sil-secili'), tehlike: true, onClick: (idler) => p.onSil(idler) }]}
        eylemler={(id) => [{ ad: M('yen.sil'), tehlike: true, onClick: () => p.onSil([id]) }]}
      />
      {kalemHatasi !== null && p.denendi ? (
        <p role="alert" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--status-danger))' }}>
          {kalemHatasi}
        </p>
      ) : null}
      {p.dar && p.musteriAdi !== undefined && p.musteriAdi !== null ? (
        // Prototip telefon düzeni: satırlarla toplam kutusu arasında seçili müşterinin şeridi (ad; "ara/WhatsApp" düğmeleri telefon verisi olmadan çizilmez).
        <div data-yeni-tel-musteri="" className="vh-tel-musteri">
          <div className="vh-tel-musteri-ad">
            <b>{p.musteriAdi}</b>
          </div>
        </div>
      ) : null}
      <div data-teklif-alt="" className="vh-belge-alt">
        <div data-teklif-alt-sol="" className="vh-belge-alt-sol">
          {p.bolum.acik ? (
            <div data-yeni-bolum="" style={{ width: 'var(--alan-metin)', maxWidth: '100%' }}>
              <TextField etiket={M('tk.bolum-yeni')} deger={p.bolum.deger} onDeger={p.bolum.onDeger} yerTutucu={M('tk.bolum-ipucu')} hata={yeniBolumHatali ? M('yen.bolum-hata') : false} />
            </div>
          ) : null}
        </div>
        <div className="vh-belge-toplam-kap">
          <div data-teklif-ozet="" data-yeni-toplam="" className="vh-belge-toplam">
            <div className="vh-belge-toplam-liste">
              <div className="vh-belge-toplam-satir">
                <span>{M('yen.ara')}</span>
                <span>{paraBicimle(t.net, para, yerel)}</span>
              </div>
              {t.iskonto > 0 ? (
                <div className="vh-belge-toplam-satir" data-isk-ozet="">
                  <span>{M('tk.iskonto')}</span>
                  <span>{paraBicimle(t.iskonto, para, yerel)}</span>
                </div>
              ) : null}
              {Object.entries(t.kdvOran).map(([oran, tutar]) => (
                <div key={oran} className="vh-belge-toplam-satir">
                  <span>{doldur(M('tk.kdv-n'), { n: oran })}</span>
                  <span>{paraBicimle(tutar, para, yerel)}</span>
                </div>
              ))}
              <div data-genel-toplam="" className="vh-belge-toplam-genel">
                <span>{M('tk.genel')}</span>
                <span>{paraBicimle(t.genel, para, yerel)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** Belge toplamı (kuruş) dışarıya: alt şerit ve telefon çubuğu aynı hesaptan okur. */
export function belgeToplami(kalemler: readonly EkranKalemi[]): { readonly kdv: number; readonly genel: number } {
  const t = ekranHesabi(kalemler).toplam
  return { kdv: t.kdv, genel: t.genel }
}
