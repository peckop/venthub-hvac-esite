'use client'

import { useRouter } from 'next/navigation'
import { type CSSProperties, type ReactNode, useContext, useMemo, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { Segmented } from '@/components/ds/form/Segmented'
import { DepoKapsamiBaglam } from '@/components/ds/listing/DepoKapsami'

import { useDarEkran } from './dar-ekran'
import { ListeDurumYuvasiBaglam } from './durum-yuvasi'

/**
 * Panel "liste sayfası" kalıbı (TSR-277; prototip PanelSite.dc.html 14-25): Satış ve Ürün ekranlarının ortak sayfa kabuğu.
 * Parçalar: `ListeSayfasi` (H1 + alt yazı, yan boşluk 24), `ListeSuzgecSatiri` (kısa hap süzgeç + ana düğme + durum iletisi),
 * `liste-parcalari.tsx` (kart yığını, kart başlığı, boş kart). Veriyi çekmez; metinleri çağıranın sözlükten verdiği hazır dizgilerdir
 * (istemci bileşeni `@/i18n` almaz). Kırıntı: prototip çizimine göre (TSR-263) masaüstünde başlıkla aynı satırda "Ana sayfa /", telefonda ‹ geri oku; `kirinti` verilince çizilir.
 */

export interface ListeSayfasiProps {
  baslik: string
  /** Başlığın altındaki tek satır açıklama. */
  alt?: string
  /**
   * Başlık satırının sağındaki eylem düğmeleri (TSR-282; prototip PanelShell `data-panel-eylemler`, bundle.js 47752-48002: H1 ile aynı satır, sağda,
   * en çok 3 düğme, dolu ana düğme en sağda). Dar ekranda satır kırılırsa eylemler başlığın altında SAĞA yaslı kalır (`marginLeft: auto`).
   * Süzgeç satırındaki eylemi olan ekranlar (PanelSite: iadeler, kuponlar, site siparişleri) bunu KULLANMAZ; onların düğmesi prototipte süzgeçle aynı satırdadır.
   */
  baslikEylem?: ReactNode
  /** Telefonda `baslikEylem` yerine çizilen eylemler (prototip: Ürünler'de telefonda "Yeni ürün" başlıkta değil alt gezinmedeki "+ Yeni"dedir). Verilmezse `baslikEylem`. TSR-307: `false` telefonda hiç eylem çizmez (başlık satırı eylem sütunu açmaz). */
  baslikEylemTelefon?: ReactNode
  /** TSR-304c yuva 1 (prototip PanelShell `baslikEk`, Teklifler başlık sağ özeti): başlık satırında, eylem düğmelerinden önce çizilen özet (ör. durum payı çubuğu). Telefonda çizilmez; verilmezse hiçbir şey çizilmez. */
  ozetBaslik?: ReactNode
  /** TSR-304d: telefonda kayıt sayısı satırı başlık eylem düğmesinin ALTINA iner (prototip Kullanıcılar 375: "Kullanıcı davet et" düğmesinden sonra); varsayılan false (sayı alt yazının altında). */
  durumSonda?: boolean
  /** Ana sayfa kırıntısı + telefon geri oku (prototip çizimi); verilmezse çizilmez. */
  kirinti?: ListeKirintisi
  /**
   * Telefon başlık hâli (prototip PanelShell `desen`; ekran şablonu seçer, kalıp ikisini de çizer):
   * `'geri'` (varsayılan; `desen="defter"`, PanelUrunler): açık zeminli ‹ geri oku + H1 içerikte.
   * `'uygulama'` (`desen="detay"`, PanelOrtakListe): lacivert uygulama çubuğu (‹ geri, başlık, ⋮ diğer işlemler); H1 çubukta, eylem düğmeleri ⋮ ile açılır. Masaüstünde koyu çubuk yoktur; yalnız başlık boyu (`baslikBoyu`) aynı `desen="detay"` kuralıyla küçülür.
   */
  telefonUst?: 'geri' | 'uygulama'
  /**
   * TSR-307: telefonda başlık bloğu aralığı. `'normal'` (varsayılan; Kullanıcılar, Talepler, Ürünler ölçüsü: ‹ oku satırı için 4 px üst boşluk, alt yazıdan içeriğe 12 + akış 16)
   * ya da `'dar'` (prototip Ürün ilişkileri: oku satırı üst boşluğu yok, alt yazıdan içeriğe 8 + akış 16 = 24). Yalnız ‹ geri oku başlığında (`telefonUst: 'geri'`) etkilidir.
   */
  telefonBaslikAraligi?: 'normal' | 'dar'
  /**
   * TSR-307 (K1): masaüstünde başlık bloğu → sayfa içeriği aralığı. `'varsayilan'` (bugünkü: blok alt boşluğu 8 + akış aralığı 16 = 24) ya da `'siki'` (prototip Teklifler: 8;
   * içerik başlık bloğunun 8 px altından başlar). Telefonda etkisizdir.
   */
  icerikAraligi?: 'varsayilan' | 'siki'
  /**
   * Masaüstü başlık boyu (TSR-304; prototip PanelShell `desen`): `'sayfa'` (varsayılan; `desen="defter"/"kuyruk"`: Ürünler, Talepler) başlık ve kırıntı `--sayfa-baslik-boy` (22), satır `--sayfa-baslik-satir`;
   * `'kucuk'` (`desen="detay"`, PanelOrtakListe: kabuk `main[data-gf-kabuk]`, tokens/panel.css 107) başlık ve kırıntı `--size-h2` (20), satır 1,2, ve başlık bloğu ile gövde arası 12
   * (kabuk içeriği 12 aralıkla dizer; öteki desenlerde 24). Verilmezse `telefonUst="uygulama"` (aynı `desen="detay"`) `'kucuk'`, ötekiler `'sayfa'` verir. Telefonda etkisi yoktur.
   */
  baslikBoyu?: 'sayfa' | 'kucuk'
  /**
   * Liste tercihlerinin tarayıcı deposu kapsamı (`depoKapsami({ kullaniciId, kiraciId })`, `ds/listing/depo-kapsami-saf.ts`): sunucunun doğrulanmış oturumundan gelen kullanıcı ve kiracı kimliği.
   * Üretim ekranları bu prop'u VERMEZ: panel düzeni kapsamı sunucuda kurar (`lib/panel/liste/depo-kapsami-sunucu.ts`) ve `DepoKapsamiSaglayici` ile taşır; verilmeyen prop (undefined) o üst kapsamı devralır (ALT-478).
   * Açıkça verilen değer üst kapsamı ezer; `null` bilinçli "kapsamsız"dır (kimlik eksik): kayıt kimliği listesi hiç saklanmaz, yalnız kimliksiz görünüş tercihleri eski anahtarlarında kalır; arama metni hiçbir koşulda saklanmaz.
   */
  depoKapsami?: string | null
  /** Sayfa gövdesi: süzgeç satırı ve liste (çağıranın Suspense sınırı burada olur, başlık hemen gelir). */
  children: ReactNode
}

/** Ana sayfa kırıntısı ve telefon geri oku (prototip PanelShell konum satırı + SectionRail geri). Metinler çağıranın sözlükten verdiği dizgilerdir. */
export interface ListeKirintisi {
  /** Kırıntı yazısı ("Ana sayfa"); masaüstünde başlığın solunda "Ana sayfa /" olarak, telefonda geri okunun erişilebilir adının parçası. */
  ad: string
  /** Gidilecek adres (panel ana sayfası). */
  adres: string
  /** Telefondaki ‹ okunun erişilebilir adı ("Geri: Ana sayfa"). */
  geriAd: string
  /** `telefonUst="uygulama"` çubuğundaki ⋮ düğmesinin erişilebilir adı ("Diğer işlemler"); verilmezse ⋮ çizilmez. */
  digerAd?: string
}

const BASLIK_YAZISI: CSSProperties = {
  fontFamily: 'var(--font-baslik)',
  fontSize: 'var(--sayfa-baslik-boy, var(--size-h1))',
  fontWeight: 'var(--sayfa-baslik-agirlik, var(--weight-h1))',
  letterSpacing: 'var(--sayfa-baslik-aralik, -0.025em)',
  lineHeight: 'var(--sayfa-baslik-satir, 1.1)',
}

/** `baslikBoyu="kucuk"`: prototip kabuğunun kırıntı ve H1 kuralı (`--size-h2`, satır 1,2; `tokens/panel.css` 107). */
const KUCUK_BASLIK_SATIRI = 1.2

export function ListeSayfasi({ baslik, alt, baslikEylem, baslikEylemTelefon, ozetBaslik, durumSonda = false, kirinti, telefonUst = 'geri', telefonBaslikAraligi = 'normal', icerikAraligi = 'varsayilan', baslikBoyu, depoKapsami, children }: ListeSayfasiProps) {
  const dar = useDarEkran()
  const ustKapsam = useContext(DepoKapsamiBaglam)
  const sikiIcerik = !dar && icerikAraligi === 'siki'
  // `baslikEylemTelefon={false}`: telefonda eylem yok (null ve undefined bugünkü gibi `baslikEylem`e düşer ya da boş yuva çizer).
  const eylemTelefon = baslikEylemTelefon ?? baslikEylem
  const telefondaEylemYok = eylemTelefon === undefined || eylemTelefon === false
  const uygulamaCubugu = dar && telefonUst === 'uygulama'
  const telefonDar = dar && telefonBaslikAraligi === 'dar'
  const kucukBaslik = !dar && (baslikBoyu ?? (telefonUst === 'uygulama' ? 'kucuk' : 'sayfa')) === 'kucuk'
  const [eylemAcik, setEylemAcik] = useState(false)
  // Telefonda kayıt sayısı alt yazının hemen altında (liste çekirdeği `durumYeri = 'baslik'` ile yazar); `useState` kurucusu kararlı kimlik verir.
  const [durumYazisi, setDurumYazisi] = useState('')
  const yuva = useMemo(() => ({ yaz: setDurumYazisi }), [])
  const sayiEl = (
    <p data-liste-durum-baslik="" style={{ flex: '1 1 100%', minWidth: 0, margin: 0, marginTop: durumSonda ? 0 : 'var(--bosluk-4)' /* sonda: dış satırın 4 aralığı yeter */, fontSize: 'var(--size-body)', lineHeight: 1.5, color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>
      {durumYazisi}
    </p>
  )
  // Ölçüm (TSR-263, 26 Aralık; prototip PanelUrunler): başlık satırı y96 40 yüksek, taban hizalı; solda "Ana sayfa /" (başlıkla aynı yazı) + H1, sağda eylemler (alt boşluk 4).
  // Telefonda 44x44 ‹ geri oku (x6) ve H1 (x54, 24/700) tek satır. Yan boşluk masaüstünde 24, telefonda 16.
  return (
    <DepoKapsamiBaglam.Provider value={depoKapsami === undefined ? ustKapsam : depoKapsami}>
    <ListeDurumYuvasiBaglam.Provider value={yuva}>
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', flexGrow: 1 /* kısa içerikte alt durum şeridi pencere dibine oturur */, gap: sikiIcerik ? 'var(--bosluk-8)' : kucukBaslik ? 'var(--bosluk-12)' : 'var(--bosluk-16)', padding: dar ? '0 var(--bosluk-16) var(--bosluk-40)' : '0 var(--bosluk-24) var(--bosluk-40)' }}>
      {uygulamaCubugu ? (
        // Lacivert uygulama çubuğu (prototip PanelShell `vh-tel-ust`, belge.css): ‹ başlık ⋮; H1 burada (içerikte yinelenmez).
        <div data-tel-kayit-ust="" data-liste-uygulama-cubugu="">
          <div className="vh-tel-ust" style={{ marginTop: 0 }}>
            {kirinti === undefined ? null : (
              <a href={kirinti.adres} className="vh-tel-geri" aria-label={kirinti.geriAd} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>
                <span aria-hidden="true">‹</span>
              </a>
            )}
            <h1 className="vh-tel-no" style={{ margin: 0 }}>{baslik}</h1>
            {kirinti?.digerAd === undefined || telefondaEylemYok ? null : (
              <button type="button" className="vh-tel-geri vh-tel-uc" aria-label={kirinti.digerAd} aria-expanded={eylemAcik} onClick={() => setEylemAcik((a) => !a)}>
                <span aria-hidden="true">⋮</span>
              </button>
            )}
          </div>
        </div>
      ) : null}
      <div style={{ paddingTop: dar ? (telefonDar ? 'var(--bosluk-10)' /* prototip: ‹ okunun 4'ü dışarıda, toplam 10 */ : 'var(--bosluk-6)') : 'var(--bosluk-12)', marginBottom: dar ? (uygulamaCubugu || telefonDar ? 'var(--bosluk-8)' /* prototip: alt yazı ile içerik arası tek 24 (burada 8 + ana akış aralığı 16) */ : 'var(--bosluk-12)') : kucukBaslik || sikiIcerik ? 0 : 'var(--bosluk-8)' }}>
        {/* Alt yazı ve telefon kayıt sayısı SOL SÜTUNUN içindedir (prototip PanelTalepler ölçümü 26 Aralık): eylem düğmeleri satırın tabanına (alt yazının altına, alt boşluk 4) hizalanır;
            masaüstünde alt yazı kırıntı + H1 satırının 6 px altında x24, telefonda ‹ okunun yanında H1'in altında (x54). */}
        <div data-liste-baslik="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: dar ? 'center' : 'flex-end', justifyContent: 'space-between', gap: dar ? 'var(--bosluk-4)' : 'var(--bosluk-8) var(--bosluk-24)' }}>
          <div style={{ flex: dar ? '1 1 100%' : '1 1 0', minWidth: 0, display: 'flex', flexDirection: dar ? 'row' : 'column', flexWrap: dar ? 'wrap' : undefined, alignItems: dar ? 'center' : 'stretch' }}>
            {dar && !uygulamaCubugu && kirinti !== undefined ? (
              <a
                href={kirinti.adres}
                aria-label={kirinti.geriAd}
                style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 'var(--hedef-dokunma, 44px)', height: 'var(--hedef-dokunma, 44px)', marginInlineStart: 'calc(-1 * var(--bosluk-10))', marginInlineEnd: 'var(--bosluk-4)', marginTop: telefonDar && (alt === undefined || alt === '') ? 'calc(-1 * var(--bosluk-4))' : undefined /* prototip 375 (Teklifler): alt yazısız başlık kabı 40, ‹ oku 44 ve 4 px yukarı taşar (y 114,8; kap y 118,8) */, fontSize: 'var(--bosluk-28, 28px)', lineHeight: 1, borderRadius: 'var(--radius-kucuk)', color: 'hsl(var(--primary-navy))', textDecoration: 'none' }}
              >
                <span aria-hidden="true">‹</span>
              </a>
            ) : null}
            <div style={{ flex: dar ? '1 1 0' : undefined, minWidth: 0, paddingTop: dar && kirinti !== undefined && !uygulamaCubugu && !telefonDar ? 'var(--bosluk-4)' /* yalnız satırda ‹ oku varken; uygulama çubuğunda ok çubukta */ : undefined }}>
              <div style={{ display: 'flex', alignItems: 'baseline' }}>
                {dar || kirinti === undefined ? null : (
                  <a href={kirinti.adres} style={{ ...BASLIK_YAZISI, ...(kucukBaslik ? { fontSize: 'var(--size-h2)', lineHeight: KUCUK_BASLIK_SATIRI } : null), letterSpacing: 'normal', flex: 'none', marginInlineEnd: 'var(--bosluk-6)', borderRadius: 'var(--radius-kucuk)', color: 'hsl(var(--text-strong))', textDecoration: 'none', whiteSpace: 'nowrap' }}>
                    {kirinti.ad}
                    <span aria-hidden="true"> /</span>
                  </a>
                )}
                {uygulamaCubugu ? null : (
                  <div style={{ flex: '1 1 0', minWidth: 0 }}>
                    <PageTitle baslik={baslik} mobil={dar} kucuk={kucukBaslik} satir={kucukBaslik ? KUCUK_BASLIK_SATIRI : undefined} />
                  </div>
                )}
              </div>
              {/* Alt başlık (prototip ölçümü 26 Aralık): 13/400 (--size-body-small), satır 1.55, --text-body (#333), en çok 68ch (13 px yazıyla ≈436). */}
              {alt === undefined || alt === '' ? null : (
                <p style={{ margin: 0, marginTop: dar ? 'var(--bosluk-2)' : 'var(--bosluk-6)', maxWidth: '68ch', fontSize: 'var(--size-body-small)', lineHeight: 1.55, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{alt}</p>
              )}
            </div>
            {/* Telefonda kayıt sayısı (prototip PanelShell `durum`, ölçüm 26 Aralık TSR-304): ‹ okunun ve başlık bloğunun ALTINDA, sayfa soluna yaslı (x16), tam genişlik, alt yazının 4 px altında,
                14/400, satır 1,5 (yükseklik 21), --text-body; masaüstünde alt yapışkan şeritte. Sol sütun dar ekranda sarar: ok + başlık bloğu üst satır, sayı kendi satırı. */}
            {dar && durumYazisi !== '' && !durumSonda ? sayiEl : null}
          </div>
          {dar || ozetBaslik === undefined ? null : <div data-baslik-ozet="" style={{ flex: 'none', minWidth: 0, marginInlineStart: 'auto' }}>{ozetBaslik}</div>}
          {(dar ? telefondaEylemYok : baslikEylem === undefined) || (uygulamaCubugu && !eylemAcik) ? null : (
            <div data-baslik-eylem="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 'var(--bosluk-8)', paddingBottom: dar ? 0 : 'var(--bosluk-4)', marginInlineStart: 'auto' }}>
              {dar ? eylemTelefon : baslikEylem}
            </div>
          )}
          {dar && durumYazisi !== '' && durumSonda ? sayiEl : null /* TSR-304d: sayı eylem düğmesinin ALTINDA (prototip Kullanıcılar 375) */}
        </div>
      </div>
      {children}
    </main>
    </ListeDurumYuvasiBaglam.Provider>
    </DepoKapsamiBaglam.Provider>
  )
}

export interface ListeSuzgecSatiriProps {
  secenekler: ReadonlyArray<{ id: string; ad: string }>
  /** Seçili sekme; çağıran varsayılan olarak İLK sekmeyi verir ("Hepsi" değil). */
  secili: string
  /** Sekme kimliği → gidilecek adres (sunucu süzgeci adreste durur). */
  adresler: Readonly<Record<string, string>>
  /** Süzgecin erişilebilir adı. */
  etiket: string
  /** Ana düğme (dolu kiremit, sayfada tek). `onClick` yoksa düğme etkin görünür, basılınca `henuzAcik` iletisi çıkar. */
  eylem?: { ad: string; onClick?: () => void }
  /** "Henüz açık değil" (sözlük `pu.henuz-acik-degil`). */
  henuzAcik: string
}

export function ListeSuzgecSatiri({ secenekler, secili, adresler, etiket, eylem, henuzAcik }: ListeSuzgecSatiriProps) {
  const yonlendirici = useRouter()
  const [ileti, setIleti] = useState('')
  const tikla = (): void => {
    if (eylem?.onClick === undefined) setIleti(henuzAcik)
    else {
      setIleti('')
      eylem.onClick()
    }
  }
  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <Segmented
          secenekler={secenekler.map((s) => ({ id: s.id, ad: s.ad }))}
          secili={secili}
          etiket={etiket}
          onSec={(id) => {
            const adres = adresler[id]
            if (adres !== undefined) yonlendirici.push(adres)
          }}
        />
        {eylem === undefined ? null : (
          <Button tur="ana" onClick={tikla}>
            {eylem.ad}
          </Button>
        )}
      </div>
      {/* Durum iletisi yalnız basılınca eklenir: sayfada başka `role="status"` (ör. kesildi uyarısı) varsa boş bölge onu bozmasın. */}
      {ileti === '' ? null : (
        <p role="status" aria-live="polite" style={{ margin: 0, marginTop: 'var(--bosluk-12)', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
          {ileti}
        </p>
      )}
    </div>
  )
}
