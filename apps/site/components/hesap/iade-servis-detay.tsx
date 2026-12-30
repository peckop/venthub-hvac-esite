import { useState } from 'react'
import { Button } from '@/components/ds/button'
import { TextField } from '@/components/ds/form'
import { PhotoStage } from '@/components/ds/photo/PhotoStage'
import type { Dil } from '@/lib/dil'
import { IADE_ADIM_SAYISI, type IadeAdimi } from '@/lib/hesap/iade-ortak'
import { adimAnahtari } from './iade-servis-liste'
import type { IadeSatiri } from './iade-servis-ortak'
import type { HesapAnahtari } from './metin'
import { siparisTarihi } from './siparis-ortak'

/**
 * Seçili talep paneli (prototip HesapIadeServis.dc `SeciliTalepPanel`; TSR-255 IS-9, IS-10; STS-157 prototipten yeniden kuruldu): (a) ürün kartı,
 * (c) "Aşama Çizelgesi" (3 adım), (d) "Talep Bilgileri" (Sipariş, Ürün, Miktar, Neden) ve (e) "Yazışma". Yazışma ÇİZİLİR ama gönderilmez (IS-10 A): müşterinin
 * ilk notu ("Siz") görünür, "Yanıt yaz..." alanı ve "Gönder" vardır (yanıt boşken Gönder pasif); Gönder ağ çağrısı yapmaz, mesaj eklemez, yalnız "Gönderim henüz
 * açık değil" der. (b) onarım bedeli onayı ve (f) fotoğraflar kaynak olmadığı için çizilmez (IS-11, IS-12); prototipin "Firma" yanıtı da kaynak (yönetici notu
 * müşteriye okunmaz) olmadığı için yoktur. Görünüm tümüyle `hesap.css` `[data-isv-*]` kurallarındadır.
 */

type M = (anahtar: HesapAnahtari) => string

function Cizelge({ m, adim }: { m: M; adim: IadeAdimi | null }) {
  return (
    <ol data-isv-cizelge-liste="">
      {Array.from({ length: IADE_ADIM_SAYISI }, (_, i) => {
        const sira = (i + 1) as IadeAdimi
        const gecmis = adim !== null && sira < adim
        const simdi = adim !== null && sira === adim
        const bitti = gecmis || (simdi && adim === IADE_ADIM_SAYISI)
        return (
          <li key={sira} data-isv-cizelge-satir="" data-adim-durum={gecmis ? 'tamam' : simdi ? 'simdi' : 'bekliyor'}>
            <span data-isv-cizelge-ad="" data-adim-durum={bitti ? 'tamam' : simdi ? 'simdi' : 'bekliyor'}>{`${sira}. ${m(adimAnahtari(sira))}`}</span>
            <span>{gecmis ? m('isv.a-tamam') : simdi ? m('isv.a-simdi') : '—'}</span>
          </li>
        )
      })}
    </ol>
  )
}

/** Makine kodu görünümü: en az bir "_" ya da "-" ayracı taşıyan küçük harf/rakam dizisi (wrong_item) ya da bilinen İngilizce tek sözcük kodu. Tek sözcüklü Türkçe metin ("bozuk") makine kodu sayılmaz. */
const MAKINE_KODU = /^[a-z0-9]+([_-][a-z0-9]+)+$/
const INGILIZCE_KODLAR: ReadonlySet<string> = new Set(['damaged', 'defective', 'faulty', 'broken', 'missing', 'other', 'wrong', 'unwanted'])
const makineKodu = (s: string): boolean => MAKINE_KODU.test(s) || INGILIZCE_KODLAR.has(s)

export function IadeDetay({ m, dil, satir }: { m: M; dil: Dil; satir: IadeSatiri }) {
  const [yanit, setYanit] = useState('')
  const [kapali, setKapali] = useState(false)
  const durum = satir.durumAnahtari === null ? '' : m(satir.durumAnahtari as HesapAnahtari)
  // Bilinen kod → sözlük etiketi; serbest metin (eski akış) olduğu gibi; ayraçlı makine kodu (wrong_item) ya da bilinen İngilizce kod (damaged, other) ham görünmez → genel "Diğer"; tek sözcüklü Türkçe metin ("bozuk") aynen.
  const nedenMetni =
    satir.nedenAnahtari !== null ? m(satir.nedenAnahtari) : makineKodu(satir.nedenMetni) ? m('isv.n-diger') : satir.nedenMetni
  const bilgi: [HesapAnahtari, string][] = [
    ['isv.b-siparis', satir.siparisNo ?? ''],
    ['isv.b-urun', satir.urun ?? ''],
    ['isv.b-miktar', satir.miktar === null ? '' : String(satir.miktar)],
    ['isv.b-neden', nedenMetni],
  ]
  return (
    <aside aria-label={m('isv.detay-aria')} data-isv-panel="">
      <div data-isv-urun-kart="" data-isv-fotolu={satir.foto ? '' : undefined}>
        {/* Fotoğraf yoksa kutu çizilmez (boş beyaz kare yok); varsa ürün fotoğrafı DS sahnesinde, köşe --radius-kucuk. */}
        {satir.foto ? <PhotoStage src={satir.foto} alt="" boy="satir" genislik="var(--bosluk-40)" yukseklik="var(--bosluk-40)" kose="var(--radius-kucuk)" data-isv-ikon="" /> : null}
        <div>
          <div data-isv-urun-ad="">{`${satir.urun ?? m('isv.talep')} · ${satir.no}`}</div>
          <div data-isv-meta="">{[m('isv.t-iade'), siparisTarihi(satir.tarih, dil), durum].filter((p) => p !== '').join(' · ')}</div>
        </div>
      </div>
      <section aria-label={m('isv.cizelge')}>
        <div data-isv-alt-baslik="">{m('isv.cizelge')}</div>
        <Cizelge m={m} adim={satir.adim} />
      </section>
      <section aria-label={m('isv.bilgi')}>
        <div data-isv-alt-baslik="">{m('isv.bilgi')}</div>
        <dl>
          {bilgi
            .filter(([, deger]) => deger !== '')
            .map(([anahtar, deger]) => (
              <div key={anahtar} data-isv-cizelge-satir="">
                <dt>{m(anahtar)}</dt>
                <dd>{deger}</dd>
              </div>
            ))}
        </dl>
      </section>
      <section aria-label={m('isv.yazisma')}>
        <div data-isv-alt-baslik="">{m('isv.yazisma')}</div>
        <div data-isv-mesaj-liste="">
          {satir.not === null ? null : (
            <div data-isv-mesaj="">
              <div data-isv-mesaj-ust="">
                <span>{m('isv.siz')}</span>
                <span>{siparisTarihi(satir.tarih, dil)}</span>
              </div>
              <div data-isv-mesaj-metin="">{satir.not}</div>
            </div>
          )}
        </div>
        <div data-isv-yanit-satir="">
          {/* DS TextField (köşe --radius-kucuk, 44 yükseklik) ve DS Button: "Gönder" kendi genişliğini alır, kesilmez. Etiket görünmez (aria-label), yer tutucu görünür. */}
          <TextField
            etiket={m('isv.yanit-yaz')}
            etiketGizli
            yerTutucu={m('isv.yanit-yaz')}
            deger={yanit}
            onDeger={(d) => {
              setYanit(d)
              setKapali(false)
            }}
          />
          <Button tur="sade" data-isv-yanit-btn="" disabled={yanit.trim() === ''} onClick={() => setKapali(true)}>
            {m('isv.gonder')}
          </Button>
        </div>
        {kapali ? (
          <p role="status" data-isv-kapali="">
            {m('geriarama.kapali')}
          </p>
        ) : null}
      </section>
    </aside>
  )
}
