import type { ReactElement } from 'react'
import { Button } from '@/components/ds/button/Button'
import { FAQ } from '@/components/ds/content/FAQ'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { CompareTable } from '@/components/ds/data/CompareTable'
import { SpecGrid } from '@/components/ds/data/SpecGrid'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { kiraciIletisimi } from '@/lib/iletisim/veri'
import { modelSayfaVerisi, type KademeSatiri, type ModelSayfaVerisi } from '@/lib/katalog/sayfa/model-sayfasi'
import { MODEL_YUKLEYICILERI } from '@/lib/katalog/sayfa/model-sayfasi-yukleyiciler'
import { egriMetni, kapakMetni, listeMetni } from '@/lib/katalog/sayfa/model-metin'
import type { SayfaTuru } from '@/lib/katalog/sayfa/tur'
import { rotaAdresi } from '@/lib/rota'
import { ModelEgri } from './model-egri'
import { ModelKapagi } from './model-kapak'
import { ModelSeriListesi } from './model-seri-listesi'
import { ModelSonGez } from './model-son-gez'
import { SayfaKabi } from './liste-bolumleri'

/**
 * Model (ürün) sayfası gövdesi (TSR-150, şartname MD-1..57'nin URUN payı; prototip `templates/urun/Urun.dc.html`). Sayfa dosyası yalnız
 * `modelGovdesiVarsa` çağırır: tür model değilse `null` (genel gövdeye düşülür). SUNUCU bileşenidir; istemci uçları kapak, eğri ve seri listesidir.
 *
 * Sıra (prototip): konum + bölüm sekmeleri · kapak · ürün hakkında · teknik özellikler (kademe tablosu + gruplar) · ölçüler · fan eğrisi · bu üründeki
 * modeller · SSS. Veri olmayan bölüm (ve sekmesi) çizilmez (MD-5). "Bu PR'da yok" olanlar: ses bölümü (Lp/Lw tabloları katalogda boş), ölçü çizimi ve
 * harf çipleri (çizim ve konum verisi yok), aksesuarlar (kayıt yok), belgeler (dosya yok), "Sırada ne var" (kabuk kararı), satış kipi (fiyat kapalı).
 *
 * Çözümü var ama verisi okunamayan model SESSİZ BOŞ SAYFA vermez (EK-1d): başlık, açıklama ve "Ürünler" çıkışı çizilir.
 */

const bolumKimligi = {
  hakkinda: 'k-hakkinda',
  teknik: 'k-teknik',
  olculer: 'k-olculer',
  egri: 'k-egri',
  modeller: 'k-modeller',
  sss: 'k-sss',
} as const

const BOLUM_STILI = { scrollMarginTop: 'var(--capa-pay)' } as const

const KADEME_SATIRLARI: ReadonlyArray<{ alan: keyof Omit<KademeSatiri, 'ad'>; ad: 't.debi' | 't.statik-basinc' | 't.guc' | 'ds.akim' | 't.devir'; birim: 'ds.birim-debi' | 'ds.birim-basinc' | 'ds.birim-guc-w' | 'ds.birim-akim' | 'ds.birim-devir' }> = [
  { alan: 'debi', ad: 't.debi', birim: 'ds.birim-debi' },
  { alan: 'basinc', ad: 't.statik-basinc', birim: 'ds.birim-basinc' },
  { alan: 'guc', ad: 't.guc', birim: 'ds.birim-guc-w' },
  { alan: 'akim', ad: 'ds.akim', birim: 'ds.birim-akim' },
  { alan: 'devir', ad: 't.devir', birim: 'ds.birim-devir' },
]

const doldur = (sablon: string, degerler: Record<string, string>): string => Object.entries(degerler).reduce((m, [a, d]) => m.split(`{${a}}`).join(d), sablon)

/** Model bulunamadı ya da okunamadı: başlık, açıklama ve ürünler listesine çıkış (EK-1d, MD-56). */
export function ModelBulunamadi({ dil }: { dil: Dil }) {
  const s = sozluk(dil)
  const urunler = rotaAdresi('kok', 'urunler', dil)
  return (
    <SayfaKabi tur="urun">
      <PageTitle baslik={s['ds.model-yok-h1']} alt={s['ds.model-yok']}>
        {urunler === null ? null : <Button tur="cerceveli" href={urunler}>{s['t.urunler']}</Button>}
      </PageTitle>
    </SayfaKabi>
  )
}

export function ModelGovdesi({ dil, veri }: { dil: Dil; veri: ModelSayfaVerisi }) {
  const s = sozluk(dil)
  const yerelDil = dil === 'tr' ? 'TR' : 'EN'
  const urunler = rotaAdresi('kok', 'urunler', dil)
  const urunlerAdi = s['tx.e_urunler']
  const urunlerBag = urunler === null ? {} : { href: urunler }
  const wa = kiraciIletisimi().whatsapp
  const etiketOf = { debi: s['t.debi'], basinc: s['t.statik-basinc'], guc: s['t.guc'], ses: s['t.ses'] } as const

  const kademeler = veri.kademeTablosu
  const kademeSatirlari = KADEME_SATIRLARI.filter((r) => kademeler.some((k) => k[r.alan] !== null))
  const modelleriGoster = veri.komsular.length > 1

  const adaylar: Array<{ id: string; ad: string } | null> = [
    veri.aciklama === null ? null : { id: bolumKimligi.hakkinda, ad: s['t.urun-hakkinda'] },
    veri.teknik.length > 0 || kademeSatirlari.length > 0 ? { id: bolumKimligi.teknik, ad: s['t.teknik-ozellikler'] } : null,
    veri.olculer.length > 0 ? { id: bolumKimligi.olculer, ad: s['ds.olculer'] } : null,
    veri.egri.length > 0 ? { id: bolumKimligi.egri, ad: s['t.performans'] } : null,
    modelleriGoster ? { id: bolumKimligi.modeller, ad: s['ds.serideki-modeller'] } : null,
    veri.sss.length > 0 ? { id: bolumKimligi.sss, ad: s['t.sss'] } : null,
  ]
  const bolumler = adaylar.filter((b): b is { id: string; ad: string } => b !== null)

  const kademeBasligi = doldur(s['ds.kademe-baslik'], { liste: kademeSatirlari.map((r) => s[r.ad].toLocaleLowerCase(dil === 'tr' ? 'tr-TR' : 'en-GB')).join(', ') })
  const stokMesaji = doldur(s['ds.guven-stok-mesaj-sku'], { ad: veri.ad, sku: veri.sku })

  return (
    <SayfaKabi tur="urun">
      <ModelSonGez veri={veri} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sayfa-ara)', minWidth: 0 }}>
        <ModelKapagi
          dil={dil}
          sku={veri.sku}
          ad={veri.ad}
          {...(veri.seriAdi === undefined ? {} : { seriAdi: veri.seriAdi })}
          {...(veri.marka === undefined ? {} : { marka: veri.marka })}
          gorseller={veri.gorseller}
          seriGorseli={veri.seriGorseli}
          degerler={veri.kapakDegerleri.map((d) => ({ ad: etiketOf[d.kod], v: d.v, birim: d.birim }))}
          adlar={veri.adlar}
          adresler={veri.adresler}
          komsular={veri.komsular}
          {...(veri.cap === undefined ? {} : { cap: veri.cap })}
          garantiYil={veri.garantiYil}
          {...(wa === undefined ? {} : { wa })}
          konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: urunlerAdi, ...urunlerBag }, ...veri.konum]}
          geri={{ ad: urunlerAdi, ...urunlerBag }}
          bolumler={bolumler}
          metin={kapakMetni(dil)}
          guvenMetni={{ garanti: veri.garantiYil === null ? null : doldur(s['ds.guven-garanti'], { n: String(veri.garantiYil) }), stok: s['ds.guven-stok-sor'], stokMesaji }}
          urunKonusu={veri.ad}
          capEtiketi={s['ds.cap-mm']}
        />
        {veri.aciklama === null ? null : (
          <section id={bolumKimligi.hakkinda} data-bolum="" style={BOLUM_STILI}>
            <SectionHeading baslik={s['t.urun-hakkinda']} />
            <p style={{ margin: 0, maxWidth: 760, fontSize: 'var(--size-body)', lineHeight: 1.6, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{veri.aciklama}</p>
          </section>
        )}
        {bolumler.some((b) => b.id === bolumKimligi.teknik) ? (
          <section id={bolumKimligi.teknik} data-bolum="" style={{ ...BOLUM_STILI, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
            <SectionHeading baslik={s['t.teknik-ozellikler']} />
            {kademeSatirlari.length === 0 ? null : (
              <>
                <SectionHeading seviye={3} baslik={kademeBasligi} />
                <CompareTable
                  dil={yerelDil}
                  kartIci
                  kolonlar={kademeler.map((k) => ({ kisa: k.ad }))}
                  satirlar={kademeSatirlari.map((r) => ({ ad: s[r.ad], birim: s[r.birim], degerler: kademeler.map((k) => k[r.alan]) }))}
                  ozellikEtiketi={s['t.teknik-ozellikler']}
                />
              </>
            )}
            {veri.teknik.map((g) => (
              <div key={g.kod} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
                <SectionHeading seviye={3} baslik={g.ad} />
                <SpecGrid satirlar={g.satirlar.map((r) => ({ ad: r.ad, v: r.v }))} />
              </div>
            ))}
          </section>
        ) : null}
        {veri.olculer.length === 0 ? null : (
          <section id={bolumKimligi.olculer} data-bolum="" style={BOLUM_STILI}>
            <SectionHeading baslik={s['ds.olculer']} alt={s['ds.olcu-notu-mm']} />
            <SpecGrid kod satirlar={veri.olculer.map((r) => ({ ad: r.ad, v: r.v }))} />
          </section>
        )}
        {veri.egri.length === 0 ? null : (
          <section id={bolumKimligi.egri} data-bolum="" style={BOLUM_STILI}>
            <SectionHeading baslik={s['t.fan-egrisi']} />
            <ModelEgri dil={dil} {...(veri.cap === undefined ? {} : { cap: veri.cap })} kademeler={veri.egri} metin={egriMetni(dil)} />
          </section>
        )}
        {modelleriGoster ? (
          <section id={bolumKimligi.modeller} data-bolum="" style={BOLUM_STILI}>
            <ModelSeriListesi
              dil={dil}
              baslik={s['ds.serideki-modeller']}
              {...(veri.seriAdi === undefined ? {} : { seriAdi: veri.seriAdi })}
              modeller={veri.komsular}
              sutunlar={veri.sutunlar.map((k) => s[`kol.${k}`])}
              metin={listeMetni(dil)}
            />
          </section>
        ) : null}
        {veri.sss.length === 0 ? null : (
          <section id={bolumKimligi.sss} data-bolum="" style={BOLUM_STILI}>
            <FAQ baslik={s['ds.sss-b']} sorular={veri.sss.map((q) => ({ soru: q.soru, cevap: q.cevap }))} tekAcik dil={yerelDil} />
          </section>
        )}
      </div>
    </SayfaKabi>
  )
}

/**
 * Adres bir model sayfasıysa gövde, değilse `null` (çağıran sayfa genel gövdeye düşer). Okuma hatası fırlatılır (sayfa önbelleğe girmez).
 * Verisi okunamayan model "bulunamadı" gövdesini alır, sessiz boş sayfa vermez.
 */
export async function modelGovdesiVarsa({ dil, slug, tur }: { dil: Dil; slug: string; tur: SayfaTuru }): Promise<ReactElement | null> {
  if (tur !== 'urun') return null
  const s = sozluk(dil)
  const veri = await modelSayfaVerisi(slug, dil, MODEL_YUKLEYICILERI, { evet: s['t.evet'], hayir: s['t.hayir'], hiz: (n) => doldur(s['ds.n-hiz'], { n: String(n) }) })
  if (veri === null) return <ModelBulunamadi dil={dil} />
  return <ModelGovdesi dil={dil} veri={veri} />
}
