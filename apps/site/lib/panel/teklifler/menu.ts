import type { UiDurum } from './durum'
import type { TeklifKaydi } from './okuma'

/**
 * Teklifler SATIR menüsü (⋯ ve sağ tık; prototip teklifler-mantik.js 184-190, durum eylemleri belge.js:28-39). Saf: DOM ve React yok.
 * Sıra prototipteki gibidir: sıradaki işler (duruma göre) · Çoğalt · Önizle · Not ekle / Görev planla · ayırıcı · riskli işler (kırmızı, "…") · Sil (kırmızı).
 * Bu dilim SALT OKUNUR: hiçbir madde veri yazmaz, hepsi "Henüz açık değil" kapalı çizilir (Çoğalt kopya YAZAR, Önizle belge sayfası olmadığı için açılamaz).
 * Her duruma çıkan maddeler prototip durum makinesinden ELLE yazılmıştır (`DURUM.teklif`); koda ikinci bir durum listesi yoktur, durumlar `durum.ts`'tendir.
 *
 * Servis teklifine özgü maddeler (iş emri aç) ve e-belge/tahsilat maddeleri (fatura türleri) teklifte çıkmaz; "Müşteri onayını kaydet" yalnız onay yetkili rolde
 * görünür (prototip `onayla` yetkisi): bu ekranda oturumun onay yetkisi okunmadığından madde çizilir ama kapalıdır.
 */
export type MenuKimlik =
  | 'hazirla'
  | 'gonder'
  | 'kabul_taslak'
  | 'siparise'
  | 'onayla'
  | 'reddet'
  | 'kabul'
  | 'kayip'
  | 'sure_doldu'
  | 'kalani_kapat'
  | 'is_emri_git'
  | 'cogalt'
  | 'onizle'
  | 'not_gorev'
  | 'yazdir'
  | 'no_kopyala'
  | 'bag_kopyala'
  | 'iptal'
  | 'geri_cek'
  | 'revize'
  | 'sil'

export interface MenuMaddesi {
  readonly id: MenuKimlik
  /** Sözlük anahtarları; birden fazlaysa " / " ile birleşir (Not ekle / Görev planla). */
  readonly anahtarlar: readonly string[]
  /** Riskli iş (kırmızı): ad sonuna "…" gelir, ayırıcıdan sonra durur. */
  readonly tehlike: boolean
  /** Adın sonuna "…" gelir (belgede neden/onay penceresi açan iş). */
  readonly uc: boolean
}

const MADDE: Readonly<Record<MenuKimlik, Omit<MenuMaddesi, 'id'>>> = {
  hazirla: { anahtarlar: ['bl.e-hazirla'], tehlike: false, uc: false },
  gonder: { anahtarlar: ['bl.e-gonder'], tehlike: false, uc: false },
  kabul_taslak: { anahtarlar: ['bl.e-kabul_taslak'], tehlike: false, uc: false },
  siparise: { anahtarlar: ['bl.e-siparise'], tehlike: false, uc: false },
  onayla: { anahtarlar: ['bl.e-onayla'], tehlike: false, uc: false },
  reddet: { anahtarlar: ['bl.e-reddet'], tehlike: false, uc: false },
  kabul: { anahtarlar: ['bl.e-kabul'], tehlike: false, uc: false },
  kayip: { anahtarlar: ['bl.e-kayip'], tehlike: false, uc: false },
  sure_doldu: { anahtarlar: ['bl.e-sure_doldu'], tehlike: false, uc: false },
  kalani_kapat: { anahtarlar: ['bl.e-kalani_kapat'], tehlike: false, uc: false },
  is_emri_git: { anahtarlar: ['bl.e-is_emri_git'], tehlike: false, uc: false },
  cogalt: { anahtarlar: ['bl.e-cogalt'], tehlike: false, uc: false },
  onizle: { anahtarlar: ['tk.onizle'], tehlike: false, uc: false },
  not_gorev: { anahtarlar: ['cp.y-not', 'cp.y-gorev'], tehlike: false, uc: false },
  yazdir: { anahtarlar: ['nm.yazdir'], tehlike: false, uc: false },
  no_kopyala: { anahtarlar: ['nm.no-kopyala'], tehlike: false, uc: false },
  bag_kopyala: { anahtarlar: ['nm.bag-kopyala'], tehlike: false, uc: false },
  iptal: { anahtarlar: ['bl.e-iptal'], tehlike: true, uc: true },
  geri_cek: { anahtarlar: ['bl.e-geri_cek'], tehlike: true, uc: true },
  revize: { anahtarlar: ['bl.e-revize'], tehlike: true, uc: true },
  sil: { anahtarlar: ['tk.sil'], tehlike: true, uc: false },
}

/** Sıradaki işler (riskli olmayanlar), prototip `DURUM.teklif[durum].eylem` sırasıyla. */
const ISLER: Readonly<Partial<Record<UiDurum, readonly MenuKimlik[]>>> = {
  talep: ['hazirla', 'kayip'],
  taslak: ['gonder', 'kabul_taslak', 'siparise'],
  onay_bekliyor: ['onayla', 'reddet'],
  gonderildi: ['kabul', 'kayip', 'sure_doldu'],
  kabul: ['siparise'],
  kismi_siparis: ['siparise', 'kalani_kapat'],
  is_emrine_dondu: ['is_emri_git'],
}

/** Riskli işler (ayırıcıdan sonra, kırmızı): iptal, geri çekme, revize; prototip `RISK`. */
const RISKLI: Readonly<Partial<Record<UiDurum, readonly MenuKimlik[]>>> = {
  taslak: ['iptal'],
  onay_bekliyor: ['iptal'],
  gonderildi: ['revize', 'geri_cek'],
  kabul: ['revize'],
  kismi_siparis: ['revize'],
  is_emrine_dondu: ['revize'],
  siparise_dondu: ['revize'],
  suresi_doldu: ['revize'],
}

/**
 * Menü maddesi simgesi (prototip DS `islemSimgeAd`, bundle.js components/shell/islemSimge.jsx): prototipte simge ADIN regex'inden çıkar, sayfa vermez.
 * Burada aynı sonuç madde kimliğine ELLE bağlanır (TR adlara regex koşturularak doğrulandı, 29 Aralık 2026); ad `venthub-ui-<ad>-22.svg` dosyasının adıdır.
 * `null` = prototipte bu işin simgesi yoktur (kütüphanede kopyala simgesi yok; Teklif hazırla, Reddedildi/Süresi doldu işaretle, Kalanı kapat, Geri çek, Önizle simgesiz).
 * Kalıp `ListeEylemi.simge` alanını ve simge kökünü getirince bu eşleme olduğu gibi bağlanır; kalıp gelene dek hiçbir yerde çizilmez.
 */
export type MenuSimgesi = 'ileri' | 'onay' | 'teklif-listesi' | 'ayar' | 'arti' | 'kaldir' | 'duzenle' | 'iletisim' | 'indir-pdf'

export const MENU_SIMGE: Readonly<Record<MenuKimlik, MenuSimgesi | null>> = {
  hazirla: null,
  gonder: 'ileri',
  kabul_taslak: 'onay',
  siparise: 'teklif-listesi',
  onayla: 'onay',
  reddet: 'onay',
  kabul: 'onay',
  kayip: null,
  sure_doldu: null,
  kalani_kapat: null,
  is_emri_git: 'ayar',
  cogalt: 'arti',
  onizle: null,
  not_gorev: 'iletisim',
  yazdir: 'indir-pdf',
  no_kopyala: null,
  bag_kopyala: null,
  iptal: 'kaldir',
  geri_cek: null,
  revize: 'duzenle',
  sil: 'kaldir',
}

const al = (id: MenuKimlik): MenuMaddesi => ({ id, ...MADDE[id] })

/**
 * "Sıradaki adım" (prototip `VHBelge.siradaki`, belge.js:1261): durumun ANA işi (`ana: true`, belge.js:28-39). Yalnız ADI için kullanılır; hiçbir yazma yolu açmaz.
 * Ana iş, `ISLER` listesinin ilk maddesidir (prototipte ilk madde `ana`); tek istisna süresi dolan teklifin Revize'sidir (riskli listede durur, ama prototipte `ana: true`).
 * Ana işi olmayan durumda (siparişe döndü, reddedildi, iptal, eski sürüm) `null`: o satırda hiçbir şey yazılmaz. Prototipteki "Siparişte: {no}" kolu sipariş numarası
 * okunmadığından yoktur (yalnız `siparisBagli` bilinir).
 */
export function siradakiAdim(durum: UiDurum): MenuMaddesi | null {
  const kimlik: MenuKimlik | undefined = ISLER[durum]?.[0] ?? (durum === 'suresi_doldu' ? 'revize' : undefined)
  return kimlik === undefined ? null : al(kimlik)
}

/**
 * Teklifin satır menüsü, sırayla. Sil yalnız numarasız ve siparişe bağsız teklifte (prototip `!b.kod && !(b.bag).length`). Çoğalt, Önizle ve Not/Görev her durumda vardır
 * (kayıp ve iptalde bile: "yeni iş Çoğalt ile").
 */
export function satirMenusu(t: TeklifKaydi): readonly MenuMaddesi[] {
  // Prototip satır ⋯ menüsü (teklifler-mantik.js 185-190): durum işleri · Çoğalt (belge.js eylemler0: eski sürümde yok) · Önizle · Not / Görev · riskli işler · Sil.
  // Yazdır / Numarayı kopyala / Bağlantıyı kopyala satır menüsünde YOKTUR (prototipte bunlar yalnız numara hücresinin ayrı menüsündedir, belge.js `noMenuOgeler`):
  // o menü aşağıdaki `numaraMenusu`'dur (kalıbın `numaraEylemleri` yuvası).
  const maddeler: MenuMaddesi[] = [
    ...(ISLER[t.durum] ?? []).map(al),
    ...(t.durum === 'eski_surum' ? [] : [al('cogalt')]),
    al('onizle'),
    al('not_gorev'),
    ...(RISKLI[t.durum] ?? []).map(al),
  ]
  if (t.no === null && !t.siparisBagli) maddeler.push(al('sil'))
  return maddeler
}

/**
 * Numara hücresi menüsünün adları (prototip belge.js `noMenuOgeler` 1320-1329): satır menüsünden AYRI sözlük anahtarlarıdır (Gönder "gp.tek", Revizyon "nm.revize");
 * ortak kimlikler (`MenuKimlik`) satır menüsüyle paylaşılır, riskli iş sonuna "…" gelmez (prototipte yalnız Sil kırmızıdır).
 */
const NUMARA_MADDE: Readonly<Partial<Record<MenuKimlik, Omit<MenuMaddesi, 'id'>>>> = {
  cogalt: { anahtarlar: ['nm.cogalt'], tehlike: false, uc: false },
  revize: { anahtarlar: ['nm.revize'], tehlike: false, uc: false },
  yazdir: { anahtarlar: ['nm.yazdir'], tehlike: false, uc: false },
  gonder: { anahtarlar: ['gp.tek'], tehlike: false, uc: false },
  no_kopyala: { anahtarlar: ['nm.no-kopyala'], tehlike: false, uc: false },
  bag_kopyala: { anahtarlar: ['nm.bag-kopyala'], tehlike: false, uc: false },
  sil: { anahtarlar: ['nm.sil'], tehlike: true, uc: false },
}

const numaraMadde = (id: MenuKimlik): MenuMaddesi => {
  const m = NUMARA_MADDE[id]
  if (m === undefined) throw new Error(`numara menüsünde tanımsız madde: ${id}`)
  return { id, ...m }
}

/**
 * Numara hücresinin menüsü, sırayla: Çoğalt (eski sürümde yok) · Revizyon (durum makinesinde revize eylemi olan durumlarda: `RISKLI` listesindeki revize, yani gönderildi, kabul, kısmi sipariş,
 * iş emrine döndü, siparişe döndü, süresi doldu) · Yazdır · Gönder · Numarayı kopyala (numara varsa) · Bağlantıyı kopyala · Sil (prototipte yalnız taslakta).
 * Satır ⋯ menüsünden ayrıdır ve ona dokunmaz. Yalnız kopyalama maddeleri çalışır (veri yazmaz); gerisi bu dilimde kapalı çizilir (arka ucu yok).
 */
export function numaraMenusu(t: TeklifKaydi): readonly MenuMaddesi[] {
  const kimlikler: MenuKimlik[] = [
    ...(t.durum === 'eski_surum' ? [] : (['cogalt'] as const)),
    ...((RISKLI[t.durum] ?? []).includes('revize') ? (['revize'] as const) : []),
    'yazdir',
    'gonder',
    ...(t.no === null || t.no === '' ? [] : (['no_kopyala'] as const)),
    'bag_kopyala',
    ...(t.durum === 'taslak' ? (['sil'] as const) : []),
  ]
  return kimlikler.map(numaraMadde)
}
