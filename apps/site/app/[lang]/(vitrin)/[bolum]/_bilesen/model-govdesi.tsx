import type { CSSProperties, ReactElement } from 'react'
import './model-govdesi.css'
import { Button } from '@/components/ds/button/Button'
import { FAQ } from '@/components/ds/content/FAQ'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { ModelKarsilastirmaTablosu, ModelOzellikIzgarasi } from './model-tablolar'
import { Card } from '@/components/ds/surface/Card'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import { sozluk } from '@/i18n'
import { belgeDizini, belgeIstekAdresi, seriKatalogu } from '@/lib/belgeler/veri'
import type { Dil } from '@/lib/dil'
import { sekmeBasligiMarkali } from '@/lib/katalog/sayfa/marka-on-eki'
import { kiraciIletisimi } from '@/lib/iletisim/veri'
import { komsuTablosuKur, seriModelleri } from '@/lib/katalog/sayfa/model-komsu-tablosu'
import { seriMetniDoldur, seriSayfaMetni } from '@/lib/katalog/sayfa/seri-sayfasi-metin'
import { turBulucuMetni } from '@/lib/katalog/sayfa/tur-sayfasi-metin'
import { modelSayfaVerisi, type KademeSatiri, type ModelSayfaVerisi, type SesKodu, type SesTablosu } from '@/lib/katalog/sayfa/model-sayfasi'
import { MODEL_YUKLEYICILERI } from '@/lib/katalog/sayfa/model-sayfasi-yukleyiciler'
import { egriMetni, kapakMetni, listeMetni, sesDegerNotu, sesMetni } from '@/lib/katalog/sayfa/model-metin'
import { mesafeYaz } from '@/lib/katalog/sayfa/ses-mesafe'
import type { SayfaTuru } from '@/lib/katalog/sayfa/tur'
import { rotaAdresi } from '@/lib/rota'
import { grubunOtekiTurleri } from '@/lib/katalog/sayfa/tur-ozeti'
import { gruplariOku } from './grup-okuma'
import { ModelEgriAdres } from './model-egri-adres'
import { SeriOlcu } from './seri-olcu'
import { ModelKapagi } from './model-kapak'
import { BolumSutunu } from './bolum-sutunu'
import { bosBolumleriSuz } from './bos-bolum-gizle'
import { ModelSecimSeridi } from './model-secim-seridi'
import { ModelSes } from './model-ses'
import { ModelSirada } from './model-sirada'
import { ModelSeriListesi } from './model-seri-listesi'
import { ModelSonGez } from './model-son-gez'
import { SayfaKabi } from './liste-bolumleri'
import { YapisalVeri } from './yapisal-veri'
import { konumYoluVerisi } from '@/lib/katalog/sayfa/yapisal-veri'

/**
 * Model (ürün) sayfası gövdesi (TSR-150, şartname MD-1..57'nin URUN payı; prototip `templates/urun/Urun.dc.html`). Sayfa dosyası yalnız
 * `modelGovdesiVarsa` çağırır: tür model değilse `null` (genel gövdeye düşülür). SUNUCU bileşenidir; istemci uçları kapak, eğri ve seri listesidir.
 *
 * Sıra (prototip): konum + bölüm sekmeleri · kapak · ürün hakkında · teknik özellikler (kademe tablosu + gruplar) · ölçüler · fan eğrisi · bu üründeki
 * modeller · SSS; ses bölümü fan eğrisinden sonra gelir (MD-40..44, URN-260: ses ölçeği, Lp ve Lw tabloları, değer notu; kaynak satırı YALNIZ
 * `seri_kaydi.katalogKaynak` doluysa çizilir, URN-426: Ses bölümünün altında ve "Bu üründeki modeller" notunda; alan yoksa satır da yoktur, MD-34). Veri olmayan bölüm (ve sekmesi) çizilmez (MD-5), İSTİSNA: Aksesuarlar ve
 * Belgeler her modelde çizilir (URN-281, MD-50/51: kayıt yoksa "bu seri için aksesuar listesi yok" ve "Henüz yok: ... Belge iste →"). Kapakta Ø çipi (MD-14), "Seçiminiz
 * karşılıyor mu?" (MD-21), komşu model tablosu (MD-46), "Ne zaman uygun değil" (MD-28, kayıt varsa), "Seçiminiz" şeridi (MD-26, adreste `?b=` varsa).
 * "Bu PR'da yok" olanlar: ölçü çizimi ve harf çipleri (çizim ve konum verisi yok), "Sırada ne var" (kabuk kararı), satış kipi (fiyat kapalı).
 *
 * Çözümü var ama verisi okunamayan model SESSİZ BOŞ SAYFA vermez (EK-1d): başlık, açıklama ve "Ürünler" çıkışı çizilir.
 */

const bolumKimligi = {
  hakkinda: 'k-hakkinda',
  teknik: 'k-teknik',
  olculer: 'k-olculer',
  egri: 'k-egri',
  ses: 'k-ses',
  modeller: 'k-modeller',
  aksesuar: 'k-aksesuar',
  belge: 'k-belge',
  sss: 'k-sss',
} as const

/** "Henüz yok" belge türleri (MD-51): destek formundaki belge türü adlarıyla aynı sözlük anahtarları, aynı sıra. */
const BELGE_TURU_ADLARI = ['js.Kataloglar', 'js.Teknik föyler', 'js.CAD çizimleri', 'js.Uygunluk beyanları', 'js.Kurulum kılavuzları'] as const

const BOLUM_STILI = { scrollMarginTop: 'var(--capa-pay)' } as const

const KADEME_SATIRLARI: ReadonlyArray<{ alan: keyof Omit<KademeSatiri, 'ad'>; ad: 't.debi' | 't.statik-basinc' | 't.guc' | 'ds.akim' | 't.devir'; birim: 'ds.birim-debi' | 'ds.birim-basinc' | 'ds.birim-guc-w' | 'ds.birim-akim' | 'ds.birim-devir' }> = [
  { alan: 'debi', ad: 't.debi', birim: 'ds.birim-debi' },
  { alan: 'basinc', ad: 't.statik-basinc', birim: 'ds.birim-basinc' },
  { alan: 'guc', ad: 't.guc', birim: 'ds.birim-guc-w' },
  { alan: 'akim', ad: 'ds.akim', birim: 'ds.birim-akim' },
  { alan: 'devir', ad: 't.devir', birim: 'ds.birim-devir' },
]

/**
 * `oda` satırı kataloğun tek Lp değeridir (Katalog KTL-217); adı prototipteki gibi `t.oda` ("Ortam", URN-410 ek; `ses.oda-satiri` kullanımdan çıktı). Ölçüm mesafesi satır adında değil kademe satırından gelir (URN-341: sabit "3 m"
 * yazılmaz): hepsi aynı bilinen mesafedeyse tablo başlığının yanında, karışıksa her hücrede, bilinmiyorsa hiçbir yerde yazılır.
 */
const SES_SATIR_ADLARI = { emis: 't.emis', ufleme: 't.ufleme', govde: 't.govde', oda: 't.oda' } as const satisfies Record<SesKodu, 't.emis' | 't.ufleme' | 't.govde' | 't.oda'>

/** Belgeler satırı ve eylemi (prototip `k-belge`): ad ve eylem yan yana, satır en az 56 px; eylem sarılmaz, tıklama alanı 44 px. */
const BELGE_SATIRI: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-14)', boxSizing: 'content-box' /* prototipte kutu modeli içerik kutusu: 56 + alt çizgi */, minHeight: 56, padding: '0 var(--bosluk-20)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }
const BELGE_EYLEMI: CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', fontWeight: 600, color: 'hsl(var(--primary-navy))', whiteSpace: 'nowrap', textDecoration: 'none' }

const doldur = (sablon: string, degerler: Record<string, string>): string => Object.entries(degerler).reduce((m, [a, d]) => m.split(`{${a}}`).join(d), sablon)

/** Model bulunamadı ya da okunamadı: başlık, açıklama ve ürünler listesine çıkış (EK-1d, MD-56). */
export function ModelBulunamadi({ dil }: { dil: Dil }) {
  const s = sozluk(dil)
  const urunler = rotaAdresi('kok', 'urunler', dil)
  return (
    <SayfaKabi tur="urun">
      {/* MD-56 (prototip `Urun.dc.html` `sayfaYokM`, SR-103 kalıbı): başlık (h1) + VerdictBox bilgi (etiket "Bulunamadı", gövde açıklama) + "Ürünler" çerçeveli düğme, 14 px aralıkla sola yaslı. */}
      <div data-sayfa-yok="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', alignItems: 'flex-start' }}>
        <PageTitle baslik={s['ds.model-yok-h1']} style={{ width: '100%' }} />
        <VerdictBox hal="bilgi" etiket={s['ds.sayfa-yok-b']} dil={dil === 'tr' ? 'TR' : 'EN'}>
          <span>{s['ds.model-yok']}</span>
        </VerdictBox>
        {urunler === null ? null : <Button tur="cerceveli" href={urunler}>{s['t.urunler']}</Button>}
      </div>
    </SayfaKabi>
  )
}

/**
 * MD-54: "Sırada ne var?" bandındaki "<Tür>: öteki seriler" satırı; seri sayfasıyla AYNI veri (`veri.tur`): en çok 4 seri, adresi olmayan düşer.
 * Prototip model sayfasında "türün tüm serileri" eylemi ÇİZMEZ (katalog.js:776-781: yalnız öteki seriler), bu yüzden o kart yoktur. Tür yoksa boş.
 */
function turSiradaSatiri(dil: Dil, veri: ModelSayfaVerisi, grupOtekiTurleri: GrupOtekiTurleri | null): { baslik: string; satirlar: Array<{ ad: string; alt: string; foto?: string; href: string }> } {
  const tur = veri.tur
  if (tur === null || tur === undefined) return { baslik: '', satirlar: [] }
  const m = seriSayfaMetni(dil)
  const yerel = dil === 'tr' ? 'tr-TR' : 'en-GB'
  const oteki = tur.otekiler.slice(0, 4)
  const satirlar = oteki
    .map((o) => ({
      ad: o.kisaAd ?? o.ad,
      alt: seriMetniDoldur(m.siradaNModel, { n: o.modelSayisi.toLocaleString(yerel) }),
      ...(o.foto === undefined ? {} : { foto: o.foto }),
      ...(o.href === undefined ? {} : { href: o.href }),
    }))
    .filter((o): o is typeof o & { href: string } => o.href !== undefined)
  // Prototip `katalog.js` `sonraki('model')`: türde öteki seri yoksa grubun öteki türleri ("<Grup> grubundaki öteki türler"; boş başlık kalmaz).
  if (satirlar.length === 0 && grupOtekiTurleri !== null) {
    const turSatirlari = grupOtekiTurleri.turler
      .map((t) => ({ ad: t.ad, alt: seriMetniDoldur(m.siradaNModel, { n: t.modelSayisi.toLocaleString(yerel) }), ...(t.foto === undefined ? {} : { foto: t.foto }), ...(t.href === undefined ? {} : { href: t.href }) }))
      .filter((o): o is typeof o & { href: string } => o.href !== undefined)
    if (turSatirlari.length > 0) return { baslik: seriMetniDoldur(sozluk(dil)['ss.oteki-turler'], { grup: grupOtekiTurleri.grup }), satirlar: turSatirlari }
  }
  return { baslik: seriMetniDoldur(m.siradaOteki, { tur: tur.ad }), satirlar }
}

type GrupOtekiTurleri = NonNullable<ReturnType<typeof grubunOtekiTurleri>>

export function ModelGovdesi({ dil, veri, grupOtekiTurleri = null }: { dil: Dil; veri: ModelSayfaVerisi; grupOtekiTurleri?: GrupOtekiTurleri | null }) {
  const s = sozluk(dil)
  const yerelDil = dil === 'tr' ? 'TR' : 'EN'
  const urunler = rotaAdresi('kok', 'urunler', dil)
  const urunlerAdi = s['tx.e_urunler']
  const urunlerBag = urunler === null ? {} : { href: urunler }
  const wa = kiraciIletisimi().whatsapp
  const etiketOf = { debi: s['t.debi'], basinc: s['t.statik-basinc'], guc: s['t.guc'], ses: s['t.ses'] } as const
  // Kapak ses kartı (URN-341): katalog Lp ise "Ses · Lp" ve ortak mesafe kademe satırından biliniyorsa " 2 m"; mesafe bilinmiyorsa ya da karışıksa (değer kendi
  // mesafesini yazar) mesafe iddiası yok. Tek `noise_level_db_a` değeri Lp değildir: yalnız "Ses".
  const kapakAdi = (d: ModelSayfaVerisi['kapakDegerleri'][number]): string => {
    // Debi ve basınç etiketi kaydın türünden gelir (URN-442): `max_*` kayıt "en yüksek" der, nominal kayıt bugünkü gibi kalır.
    // Etiket iki satıra iner ("Statik basınç" / "en yüksek"; kapak etiketi `pre-line`): 375'te üç kutu (debi, basınç, güç) tek şeritte birlikte görünür.
    if (d.enYuksek === true) return (d.kod === 'debi' ? s['t.debi-en-yuksek'] : s['t.statik-basinc-en-yuksek']).replace(' · ', '\n')
    if (d.kod !== 'ses' || d.lp !== true) return etiketOf[d.kod]
    return d.mesafe === undefined ? doldur(s['ses.etiket-lp'], { ad: etiketOf.ses }) : doldur(s['ses.etiket-lp-mesafe'], { ad: etiketOf.ses, m: mesafeYaz(d.mesafe, dil) })
  }

  const kademeler = veri.kademeTablosu
  const kademeSatirlari = KADEME_SATIRLARI.filter((r) => kademeler.some((k) => k[r.alan] !== null))
  // Katalog kaynak satırı (URN-426, KTL-393): yalnız `seri_kaydi.katalogKaynak` doluysa; alan yoksa ya da boşsa HİÇBİR satır çizilmez ve yerleşim değişmez.
  const katalogKaynak = (veri.katalogKaynak ?? '').trim() === '' ? null : (veri.katalogKaynak ?? '').trim()
  const seriListesi = seriModelleri(veri.sku, veri.komsular)
  const seriMotoru = veri.komsular.find((k) => k.sku === veri.sku)?.motor
  const modelleriGoster = seriListesi.length > 1

  const adaylar: Array<{ id: string; ad: string } | null> = [
    // Şerit girişi prototip koşuluna bağlı (URN-446): seri özeti varken girer; bölüm gövdesi açıklama ya da sınır varken yine çizilir.
    veri.hakkindaSeritte ? { id: bolumKimligi.hakkinda, ad: s['t.urun-hakkinda'] } : null,
    veri.teknik.length > 0 || kademeSatirlari.length > 0 ? { id: bolumKimligi.teknik, ad: s['t.teknik-ozellikler'] } : null,
    { id: bolumKimligi.olculer, ad: s['ds.olculer'] },
    veri.egri.length > 0 ? { id: bolumKimligi.egri, ad: s['t.performans'] } : null,
    veri.ses === null ? null : { id: bolumKimligi.ses, ad: s['t.ses'] },
    modelleriGoster ? { id: bolumKimligi.modeller, ad: s['ds.serideki-modeller'] } : null,
    // Aksesuarlar ve Belgeler her modelde çizilir (MD-5, MD-50, MD-51): kayıt yoksa boş durum metniyle.
    { id: bolumKimligi.aksesuar, ad: s['ds.aksesuarlar'] },
    { id: bolumKimligi.belge, ad: s['t.belgeler'] },
    // Prototip Urun.dc.html:56,86: model sayfası şeridinde "Sık sorulan sorular" (kısa "SSS" yalnız Aile.dc.html:176 seri/aile şeridinde); kayıtlı "SSS" kararı yok (25 Aralık arandı).
    { id: bolumKimligi.sss, ad: s['t.sik-sorulan-sorular'] },
  ]
  // Verisi olmayan bölüm HER kipte çizilmez (OPS 24 Aralık: prototip kuralı; 22 Aralık "—" kararı geçersiz): ne gövdesi ne şerit bağlantısı. Prototip aynı durumda
  // açık boş hâl çiziyorsa o çizilir (Aksesuarlar ve Belgeler boş durum metniyle, MD-5, MD-50, MD-51). Önizleme şalteri (URN-313) seri sayfasında kalır.
  const bosGizle = true
  const hakkindaVar = veri.aciklama !== null || veri.sinir !== null
  const olcuVar = veri.olcu !== undefined || veri.olculer.length > 0
  const sssVar = veri.sss.length > 0
  const verisiYok = new Set([hakkindaVar ? '' : bolumKimligi.hakkinda, olcuVar ? '' : bolumKimligi.olculer, sssVar ? '' : bolumKimligi.sss].filter((id) => id !== ''))
  const bolumler = bosBolumleriSuz(
    adaylar.filter((b): b is { id: string; ad: string } => b !== null),
    verisiYok,
    bosGizle,
  )

  const kademeBasligi = doldur(s['ds.kademe-baslik'], { liste: kademeSatirlari.map((r) => s[r.ad].toLocaleLowerCase(dil === 'tr' ? 'tr-TR' : 'en-GB')).join(', ') })
  // Ses tablosu sütun başlıkları (prototip: "en düşük / orta / en yüksek"): katalog kademe adları Min/Orta/Maks sözlükten çevrilir; voltaj kademeleri (4 V…) olduğu gibi kalır.
  const kademeAdi = (k: string): string => {
    // TR "Min/Orta/Maks", EN "Min/Med/Max" (`ad_en`): ikisi de aynı üç sözlük sözcüğüne gider (en düşük / orta / en yüksek; lowest / medium / highest).
    const a = k.trim().toLocaleLowerCase('en-US')
    const kucuk = (x: string): string => x.toLocaleLowerCase(dil === 'tr' ? 'tr-TR' : 'en-GB')
    return a === 'min' ? kucuk(s['hs.na-dusuk']) : a === 'orta' || a === 'med' || a === 'medium' ? kucuk(s['ds.secici-orta']) : a === 'maks' || a === 'max' ? kucuk(s['ds.en-yuksek']) : k
  }
  // Ses ölçüm mesafesi (URN-341) kademe satırından okunur; biçim sözlük şablonlarındadır.
  const mesafeli = (v: string, m: number): string => doldur(s['ses.hucre-mesafe'], { v, m: mesafeYaz(m, dil) })
  const sesTablosu = (t: SesTablosu) => (
    <ModelKarsilastirmaTablosu
      dil={yerelDil}
      kartIci
      kolonlar={t.kolonlar.map((k) => ({ kisa: kademeAdi(k) }))}
      satirlar={t.satirlar.map((r) => ({
        ad: s[SES_SATIR_ADLARI[r.kod]],
        // Karışık mesafede (2 m ve 3 m) başlıkta tek mesafe iddiası olmaz: her hücre kendi mesafesini yazar.
        degerler: r.degerler.map((d, i) => {
          if (d === null) return '—'
          const m = r.mesafeler[i] ?? null
          return t.mesafe.tur === 'karisik' && m !== null ? mesafeli(d, m) : d
        }),
      }))}
      ozellikEtiketi={s['t.ses']}
    />
  )
  // MD-22: numara yokken stok sorusu iletişim sayfasının konu formuna gider (`iletisim.tsx` KONU_ADRESI ile aynı bölüm).
  const iletisimAdresi = rotaAdresi('sabit', 'iletisim', dil)
  const stokMesaji = doldur(s['ds.guven-stok-mesaj-sku'], { ad: veri.ad, sku: veri.sku })
  // Garanti yılı kiracı ayarında yoksa öğe hiç çizilmez (prototip KT.guven: verisi olmayan öğe yok, MD-22); sabit süre yazılmaz.
  const garantiMetni = veri.garantiYil === null ? null : doldur(s['ds.guven-garanti'], { n: String(veri.garantiYil) })
  const capCipi = veri.cap === undefined ? undefined : doldur(s['md.cap-cip'], { n: String(veri.cap) })
  const egriVar = veri.egri.length > 0
  const belgeIstegi = belgeIstekAdresi(dil, [], veri.sku)
  // Belgeler (prototip katalog.js `belgeler()`, Urun.dc.html:73-77): serinin kataloğu varsa PDF indirme satırı, altına yalnız EKSİK türler. Modelde
  // föy, CAD, uygunluk ve kılavuz verisi yoktur: o türler hep eksik sayılır (Kataloglar yalnız PDF'i olmayan seride eksik sayılır).
  const katalog = seriKatalogu(belgeDizini(), veri.seriSlug)
  const belgeTurleri = BELGE_TURU_ADLARI.filter((a) => katalog === null || a !== 'js.Kataloglar').map((a) => s[a]).join(', ')
  const katalogAdi =
    katalog === null
      ? ''
      : [
          s['js.Kataloglar'],
          katalog.ad,
          katalog.sayfa === null ? null : `${String(katalog.sayfa)} ${s['ds.belge-sayfa']}`,
          katalog.pdfDil === 'en' && dil !== 'en' ? s['ds.belge-dil-en'] : null,
        ]
          .filter((p): p is string => p !== null)
          .join(' · ')
  const katalogEylemi =
    katalog === null ? '' : `${s['ds.belge-indir']} · PDF${katalog.boy === null ? '' : ` · ${String(katalog.boy).replace('.', dil === 'en' ? '.' : ',')} MB`}`
  const siradaOteki = turSiradaSatiri(dil, veri, grupOtekiTurleri)
  const teknikVar = bolumler.some((b) => b.id === bolumKimligi.teknik)
  // MD-31/32: serinin çizimi bu modele daraltılmışsa çizim + harf çipleri + ölçü tablosu (seri sayfasıyla aynı bileşen); yoksa bugünkü satırlar.
  // MD-31 (prototip `Urun.dc.html`): çizim varsa başlık altı notu "Ölçüler mm; harfler yandaki çizimde", yalnız değer satırları varsa "Ölçüler mm cinsinden".
  // Prototip `Urun.dc.html:149`: ölçüsü çizimin üstünde yazılı seride (`olcuYeri === 'cizim'`) tablo yok, not "Ölçüler mm; değerler çizimin üstünde".
  const olcuNotu = veri.olcu === undefined ? s['ds.olcu-notu-mm'] : veri.olcu.olcuYeri === 'cizim' ? s['ds.olcu-notu-cizimde'] : s['ds.olcu-notu']
  const olcuGovdesi =
    veri.olcu !== undefined ? (
      <SeriOlcu
        olcu={veri.olcu}
        dil={dil}
        metin={{
          ipucu: s['ds.olcu-ipucu'] ?? '',
          harfSec: s['ds.olcu-harf-sec'] ?? '',
          harfler: s['ds.harfler'] ?? '',
          not: seriMetniDoldur(s['ds.olcu-birim'] ?? '', { b: veri.olcu.birim }),
          veriYok: s['ds.veri-yok'] ?? '',
          secili: s['ds.secili'] ?? '',
          cizimAlt: s['ds.olculer'] ?? '',
          konumYok: s['ds.olcu-konum-yok-2'] ?? '',
          cizimdeYok: s['ds.olcu-cizimde-yok'] ?? '',
        }}
      />
    ) : veri.olculer.length === 0 ? (
      <p data-bos="" style={{ margin: 0, fontSize: 'var(--size-body)', lineHeight: 1.6, color: 'hsl(var(--text-muted))' }}>—</p>
    ) : (
      <ModelOzellikIzgarasi kod satirlar={veri.olculer.map((r) => ({ ad: r.ad, v: r.v }))} />
    )
  // Komşu tablosunun ses satırı (URN-341): sabit "Lp 3 m" yok; hepsi aynı bilinen mesafedeyse "Ses · Lp 2 m", mesafe bilinmiyorsa "Ses · Lp", karışıksa (bu modelin
  // kademe Lp'si 2 m, komşular `noise_lpa_3m_db` 3 m) satır adı mesafe iddia etmez ve her hücre kendi mesafesini yazar.
  const komsuTablosu = komsuTablosuKur(
    {
      sku: veri.sku,
      komsular: seriListesi,
      ...(veri.seriAdi === undefined ? {} : { seriAdi: veri.seriAdi }),
      ...(veri.seriTamAdi === undefined ? {} : { seriTamAdi: veri.seriTamAdi }),
      ...(veri.seriUstAdi === undefined ? {} : { seriUstAdi: veri.seriUstAdi }),
    },
    {
      debi: s['t.debi'],
      basinc: s['t.statik-basinc'],
      guc: s['t.guc'],
      ses: doldur(s['ses.etiket-lp'], { ad: s['t.ses'] }),
      sesMesafeli: (m) => doldur(s['ses.etiket-lp-mesafe'], { ad: s['t.ses'], m: mesafeYaz(m, dil) }),
      hucreMesafeli: mesafeli,
      buModel: s['ds.bu-model'],
      // Prototip `kayNot` (Urun.dc.html:102): ", katalog tablosundan." kuyruğu atılır (telefonda not tek satır); katalog kaynağı varsa başa " · " ile eklenir (`:138` `not`).
      not: [katalogKaynak, s['ds.en-yuksek-kademe'].replace(/,\s*(katalog tablosundan|from the catalogue table)\.?$/i, '')].filter((p): p is string => p !== null && p !== '').join(' · '),
    },
  )

  const yapisalKonum = [{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: urunlerAdi, ...urunlerBag }, ...veri.konum]

  return (
    <SayfaKabi tur="urun">
      {/* URN-349: yalnız BreadcrumbList; Product/Offer yok (sepet kapalı, cetvel §2, URN-138). */}
      <YapisalVeri dugumler={[konumYoluVerisi(yapisalKonum, veri.adresler[dil] ?? '')]} />
      <ModelSonGez veri={veri} dil={dil} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sayfa-ara)', minWidth: 0 }}>
        <ModelKapagi
          dil={dil}
          sku={veri.sku}
          ad={veri.ad}
          {...(veri.seriAdi === undefined ? {} : { seriAdi: veri.seriAdi })}
          {...(veri.marka === undefined ? {} : { marka: veri.marka })}
          gorseller={veri.gorseller}
          seriGorseli={veri.seriGorseli}
          degerler={veri.kapakDegerleri.map((d) => ({ ad: kapakAdi(d), v: d.v, birim: d.birim, ...(d.ek === undefined ? {} : { ek: d.ek }) }))}
          adlar={veri.adlar}
          adresler={veri.adresler}
          komsular={veri.komsular}
          {...(capCipi === undefined ? {} : { capCipi })}
          {...(egriVar ? { egriBolumu: bolumKimligi.egri } : {})}
          {...(wa === undefined ? {} : { wa })}
          konum={yapisalKonum}
          geri={{ ad: urunlerAdi, ...urunlerBag }}
          bolumler={bolumler}
          metin={kapakMetni(dil)}
          guvenMetni={{ garanti: garantiMetni, stok: s['ds.guven-stok-sor'], stokMesaji, ...(iletisimAdresi === null ? {} : { stokYedekHref: `${iletisimAdresi}#il-konu` }) }}
          urunKonusu={doldur(s['ds.urun-hizli-iletisim'], { ad: veri.ad })}
          capEtiketi={s['ds.cap-mm']}
          motorEtiketi={s['t.motor-3']}
          capMotorEtiketi={`${s['t.cap']} \u00B7 ${s['t.motor-3']}`}
        />
        <ModelSecimSeridi metin={turBulucuMetni(dil)} donAdresi={urunler} />
        <BolumSutunu>
        {bosGizle && !hakkindaVar ? null : (
        <section id={bolumKimligi.hakkinda} data-bolum="" style={{ ...BOLUM_STILI, display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)' /* URN-406: prototip k-hakkinda `gap:var(--bolum-ic)` (masaüstü 16, telefon 10) */ }}>
          <SectionHeading baslik={s['t.urun-hakkinda']} />
          {veri.aciklama === null && veri.sinir === null ? <p data-bos="" style={{ margin: 0, fontSize: 'var(--size-body)', lineHeight: 1.6, color: 'hsl(var(--text-muted))' }}>—</p> : null}
          {veri.aciklama === null ? null : (
            <p style={{ margin: 0, maxWidth: 'var(--okuma-max)', fontSize: 'var(--size-editorial)', lineHeight: 1.6, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{veri.aciklama}</p>
          )}
          {veri.sinir === null ? null : (
            <Card dolgu="var(--bosluk-16) var(--bosluk-20)">
              <div data-sinir="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}>
                <span lang={dil} style={{ fontSize: 'var(--size-caption)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'hsl(var(--text-muted))' }}>{s['ds.ne-zaman-uygun-degil']}</span>
                <p style={{ margin: 0, fontSize: 'var(--size-editorial)', lineHeight: 1.6, color: 'hsl(var(--text-body))', textWrap: 'pretty', whiteSpace: 'pre-line' }}>{veri.sinir}</p>
              </div>
            </Card>
          )}
        </section>
        )}
        {teknikVar ? (
          <section id={bolumKimligi.teknik} data-bolum="" data-ek-alt={veri.teknik.length > 0 && katalogKaynak === null ? '' : undefined} style={{ ...BOLUM_STILI, display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)', paddingBottom: veri.teknik.length > 0 && katalogKaynak === null ? 'var(--bosluk-16)' : undefined /* TSR-235: prototipte son gruptan sonra 16 px boş paragraf; telefonda `data-ek-alt` kuralı bu payı `--bolum-ic` (10) ile hesaplar */ }}>
            <SectionHeading baslik={s['t.teknik-ozellikler']} />
            {/* Prototip Urun.dc.html (MD-30/31/32): önce "Hızlara göre" tablosu, sonra Ölçüler; hız tablosu yoksa Ölçüler başlığın hemen altındadır. Sekme çubuğundaki Ölçüler çipi bu alt gruba kaydırır. */}
            {kademeSatirlari.length === 0 ? null : (
              <>
                <SectionHeading seviye={3} baslik={kademeBasligi} />
                <ModelKarsilastirmaTablosu
                  dil={yerelDil}
                  kartIci
                  kolonlar={kademeler.map((k) => ({ kisa: kademeAdi(k.ad) }))}
                  satirlar={kademeSatirlari.map((r) => ({ ad: s[r.ad], birim: s[r.birim], degerler: kademeler.map((k) => k[r.alan]) }))}
                  ozellikEtiketi={s['t.teknik-ozellikler']}
                />
              </>
            )}
            {bosGizle && !olcuVar ? null : (
              <div id={bolumKimligi.olculer} data-bolum="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)' /* URN-406: prototip `k-olcu` bloğu `gap:var(--bolum-ic)` */, scrollMarginTop: 'var(--capa-pay)' }}>
                {/* URN-410: prototip `k-olcu` başlığı notu `ek` ile verir (başlığın yanında tek satır, 13 px); `alt` ikinci satıra düşürüyordu (telefon +22,8; masaüstü +24,2). */}
                <SectionHeading seviye={3} baslik={s['ds.olculer']} ek={olcuNotu} />
                {olcuGovdesi}
              </div>
            )}
            {veri.teknik.map((g) => (
              <div key={g.kod} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)' /* TSR-235: grup başlığı ile ızgara arası prototipte `--bolum-ic` (masaüstü 16; blok başına +8); URN-406: telefonda 10 */ }}>
                <SectionHeading seviye={3} baslik={g.ad} />
                <ModelOzellikIzgarasi satirlar={g.satirlar.map((r) => ({ ad: r.ad, v: r.v }))} />
              </div>
            ))}
            {/* URN-426 ek: prototip Urun.dc.html k-teknik son paragraf teknikKaynak (= aynı Kaynak notu; Ses ve seri notuyla ÜÇÜNCÜ yer); Tasarım 30 Aralık ölçümü: Lineo Quiet'te sitede yok, -20,98 px. Alan yoksa satır da yoktur (boş paragraf payı yukarıdaki paddingBottom'da). */}
            {katalogKaynak === null ? null : (
              <p style={{ margin: 0, fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{katalogKaynak}</p>
            )}
          </section>
        ) : null}
        {teknikVar || (bosGizle && !olcuVar) ? null : (
          <section id={bolumKimligi.olculer} data-bolum="" style={BOLUM_STILI}>
            <SectionHeading baslik={s['ds.olculer']} alt={olcuNotu} />
            {olcuGovdesi}
          </section>
        )}
        {veri.egri.length === 0 ? null : (
          // URN-410: prototip k-egri başlık ile gövde arası `--bolum-ic` (16 px); düz blokta boşluk yoktu (-16).
          <section id={bolumKimligi.egri} data-bolum="" style={{ ...BOLUM_STILI, display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)' }}>
            <SectionHeading baslik={s['t.fan-egrisi']} />
            <ModelEgriAdres dil={dil} {...(veri.cap === undefined ? {} : { cap: veri.cap })} kademeler={veri.egri} metin={egriMetni(dil)} />
          </section>
        )}
        {veri.ses === null ? null : (
          <section id={bolumKimligi.ses} data-bolum="" data-ek-alt={veri.ses.emisHizlari.length === 1 || katalogKaynak !== null ? undefined : ''} style={{ ...BOLUM_STILI, ...(veri.ses.emisHizlari.length === 1 || katalogKaynak !== null ? {} : { paddingBottom: 'var(--bolum-ic)' } /* URN-410: prototipte not satırı boş da olsa akışta kalır (+16); tek hızlı modelde not zaten çizilir */), display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)' /* URN-406: prototip k-ses `gap:var(--bolum-ic)`; Lp ve Lw blokları da aynı jeton */ }}>
            <SectionHeading baslik={s['t.ses']} />
            {veri.ses.emisHizlari.length === 0 ? null : (
              <ModelSes
                dil={dil}
                sku={veri.sku}
                ad={veri.ad}
                adlar={veri.adlar}
                adresler={veri.adresler}
                {...(veri.gorseller[0] === undefined ? {} : { foto: veri.gorseller[0] })}
                hizlar={veri.ses.emisHizlari}
                metin={sesMetni(dil, veri.ses.emisMesafe)}
              />
            )}
            {veri.ses.emisHizlari.length !== 1 ? null : (
              <p style={{ margin: 0, fontSize: 'var(--size-overline)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{sesDegerNotu(dil, veri.ses.emisMesafe)}</p>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)' }}>
              <SectionHeading
                seviye={3}
                baslik={s['ds.ses-basinci-lp']}
                ek={veri.ses.lp.mesafe.tur === 'tek' ? doldur(s['ses.baslik-mesafe'], { m: mesafeYaz(veri.ses.lp.mesafe.m, dil) }) : s['ds.birim-ses']}
              />
              {sesTablosu(veri.ses.lp)}
            </div>
            {veri.ses.lw === null ? null : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)' }}>
                <SectionHeading seviye={3} baslik={s['ds.ses-gucu']} ek={s['ds.birim-ses']} />
                {sesTablosu(veri.ses.lw)}
              </div>
            )}
            {/* URN-426 (prototip Urun.dc.html:27 `sesKaynak`): bölüm sonundaki paragraf, 14 px (`--size-caption`), gövde rengi. Alan varken boş paragraf payı (data-ek-alt) bu gerçek paragrafa devredilir (+21). */}
            {katalogKaynak === null ? null : (
              <p style={{ margin: 0, fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{katalogKaynak}</p>
            )}
          </section>
        )}
        {modelleriGoster ? (
          <section id={bolumKimligi.modeller} data-bolum="" style={BOLUM_STILI}>
            <ModelSeriListesi
              dil={dil}
              baslik={s['ds.serideki-modeller']}
              altBaslik={[doldur(s['ds.n-model'], { n: String(seriListesi.length) }), seriMotoru].filter((p): p is string => p !== undefined).join(' · ')}
              cekmeceAlt={doldur(s['ds.n-model'], { n: String(seriListesi.length) })}
              tumu={{ metin: `${s['tx.e_tumu']} →`, aria: doldur(s['ds.serinin-tum-modelleri'], { n: String(seriListesi.length) }) }}
              {...(veri.seriTamAdi === undefined ? {} : { seriAdi: veri.seriTamAdi })}
              modeller={seriListesi}
              tablo={komsuTablosu}
              sutunlar={veri.sutunlar.map((k) => s[`kol.${k}`])}
              metin={listeMetni(dil)}
            />
          </section>
        ) : null}
        {/* MD-50 (prototip Urun.dc.html:30 `k-aksesuar`): bölüm boşluğu `--bolum-ic`; liste üstte ince çizgi, kalemler arası boşluk yok, her kalem 12 üst-alt dolgu ve alt çizgi; boş cümle `size-body-small`. */}
        <section id={bolumKimligi.aksesuar} data-bolum="" style={{ ...BOLUM_STILI, display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)' }}>
          <SectionHeading baslik={s['ds.aksesuarlar']} {...(veri.aksesuarlar.length === 0 || veri.aksesuarKaynak === undefined ? {} : { alt: veri.aksesuarKaynak })} />
          {veri.aksesuarlar.length === 0 ? (
            <p style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{veri.aksesuarSeriDolu === true ? s['ds.aks-model-yok'] : s['ds.aks-seri-yok']}</p>
          ) : (
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
              {veri.aksesuarlar.map((a) => (
                <li key={`${a.kod ?? ''}|${a.ad}`} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', padding: 'var(--bosluk-12) 0', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
                  <span style={{ fontSize: 'var(--size-body)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{a.kod === undefined ? a.ad : `${a.ad} · ${a.kod}`}</span>
                  {a.aciklama === undefined ? null : <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{a.aciklama}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section id={bolumKimligi.belge} data-bolum="" style={{ ...BOLUM_STILI, display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)' }}>
          <SectionHeading baslik={s['t.belgeler']} />
          {/* URN-410 ek: prototip `k-belge` (Urun.dc.html:30) satırı: ad solda, eylem sağda (nowrap, 600, lacivert) yan yana; en az 56, yan dolgu 20, alt çizgi. Boş durum satırı da aynı kalıp (telefonda alt alta düşmez). */}
          <Card data-ic-kart="" dolgu="0" style={{ gap: 0, overflow: 'hidden' }}>
            {katalog === null ? null : (
              <div data-belge-katalog="" style={BELGE_SATIRI}>
                <span>{katalogAdi}</span>
                <a href={katalog.pdf} target="_blank" rel="noopener noreferrer" style={BELGE_EYLEMI}>{katalogEylemi}</a>
              </div>
            )}
            <div data-belge-satiri="" style={BELGE_SATIRI}>
              <span>{doldur(s['ds.belge-eksik'], { tur: belgeTurleri })}</span>
              {belgeIstegi === null ? null : (
                <a href={belgeIstegi} style={BELGE_EYLEMI}>{s['md.belge-iste-ok']}</a>
              )}
            </div>
          </Card>
        </section>
        {!sssVar ? (
          bosGizle ? null : (
            <section id={bolumKimligi.sss} data-bolum="" style={{ ...BOLUM_STILI, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
              <SectionHeading baslik={s['ds.sss-b']} />
              <p data-bos="" style={{ margin: 0, fontSize: 'var(--size-body)', lineHeight: 1.6, color: 'hsl(var(--text-muted))' }}>—</p>
            </section>
          )
        ) : (
          // URN-410 ek: prototip `k-sss` başlık ile liste arasında `--bolum-ic` (telefon 10); FAQ kendi başlığıyla 14 koyuyordu (375: -4).
          <section id={bolumKimligi.sss} data-bolum="" style={{ ...BOLUM_STILI, display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)' }}>
            <SectionHeading baslik={s['ds.sss-b']} />
            <FAQ sorular={veri.sss.map((q) => ({ soru: q.soru, cevap: q.cevap }))} tekAcik dil={yerelDil} />
          </section>
        )}
        </BolumSutunu>
      {/* MD-53: "Sırada ne var?" (prototip `sonraki('model')`): Kıyasla + seri kartı. MD-54 (öteki seriler satırı) veri ister: `ModelSayfaVerisi`nde türün öteki serileri yok.
          URN-410: prototipte `data-vh-urun` gap'i `--sayfa-ara` (masaüstü 56, telefon 24) bölümlerle bandı da ayırır; sayfa kabının `gap-block`u (30) araya giriyordu (-26). Bant bu sütunun son çocuğudur. */}
      <ModelSirada
        baslik={s['ss.sirada']}
        durum={doldur(s['ss.durum'], { ad: veri.ad })}
        basaDon={s['ss.basa-don']}
        sku={veri.sku}
        bilgi={{ adlar: veri.adlar, adresler: veri.adresler, ...(veri.gorseller[0] === undefined ? {} : { foto: veri.gorseller[0] }) }}
        {...(veri.seriHref === undefined ? {} : { seriHref: veri.seriHref })}
        seriKarti={doldur(s['ss.seri-git'], { seri: veri.seriAdi ?? '' }).replace(/\s*[→↑]\s*$/, '')}
        kiyaslaKarti={s['ss.kiyasla']}
        kiyaslaNKarti={s['ss.kiyasla-n']}
        altKiyas={s['ss.alt-kiyas']}
        altKiyasSec={s['ss.alt-kiyas-sec']}
        altSeri={s['ss.alt-seri']}
        kardesVar={veri.komsular.length > 1}
        modellerHedefi={bolumKimligi.modeller}
        satirBaslik={siradaOteki.baslik}
        satirlar={siradaOteki.satirlar}
      />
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
  const veri = await modelVerisiOku(dil, slug)
  if (veri === null) return <ModelBulunamadi dil={dil} />
  // Türde öteki seri yoksa "Sırada ne var?" grubun öteki türlerini gösterir (prototip); grup okuması yalnız bu durumda yapılır.
  const turAdresi = veri.tur?.href
  const serilerBos = veri.tur !== null && veri.tur !== undefined && !veri.tur.otekiler.some((o) => o.href !== undefined)
  const grupOtekiTurleri = serilerBos && turAdresi !== undefined ? grubunOtekiTurleri(await gruplariOku(dil), turAdresi) : null
  return <ModelGovdesi dil={dil} veri={veri} grupOtekiTurleri={grupOtekiTurleri} />
}

/**
 * Model sekme başlığı (URN-252): ad marka adıyla başlıyorsa olduğu gibi, başlamıyorsa marka başa eklenir ("Vortice Vort Quadro Evo QE 60 LL").
 * Yalnız başlık; model adı ve veri değişmez. Marka yoksa ad aynen. Model verisi gövdeyle AYNI önbellekli okumalardan gelir.
 */
export async function modelSekmeBasligi({ dil, slug, ad, tur }: { dil: Dil; slug: string; ad: string; tur: string }): Promise<string> {
  if (tur !== 'urun') return ad
  return sekmeBasligiMarkali(ad, (await modelVerisiOku(dil, slug))?.marka?.ad)
}

async function modelVerisiOku(dil: Dil, slug: string): Promise<ModelSayfaVerisi | null> {
  const s = sozluk(dil)
  return modelSayfaVerisi(slug, dil, MODEL_YUKLEYICILERI, { evet: s['t.evet'], hayir: s['t.hayir'], hiz: (n) => doldur(s['ds.n-hiz'], { n: String(n) }), ustAileAdi: (ad) => doldur(s['ds.seri-kutu-ad'], { ad }), sesMesafeli: (v, m) => doldur(s['ses.hucre-mesafe'], { v, m: mesafeYaz(m, dil) }) })
}
