/**
 * Kabuğun görünen/erişilebilir metin anahtarları (ALT-261 Dalga 0, parça F).
 *
 * Kabuk düz Türkçe sabit YAZMAZ. Her kabuk bir `metin` sözlük parçası alır (anahtar → çeviri). Verilmeyen ya da boş
 * anahtarda anahtarın kendisi görünür: eksik çeviri sessiz kalmaz, gözle ve testle yakalanır. Rota düzenleri
 * `metin={...}` verir (`dilden-metin.ts`: dili doğrular, yalnız bu anahtarları sözlükten alır); kabuğun içi değişmez.
 *
 * Değerler SÖZLÜK anahtarlarıdır. Prototipte karşılığı olan beş terim üretilmiş sözlükteki mevcut anahtara bağlıdır
 * (aynı metni ikinci kez yazmak yok; prototip terimi değişirse kabuk onunla değişir): `pn.icerige-gec`, `pn.menu-kisa`,
 * `pn.menu`, `tx.e_konumN`, `f.dil`. Prototipte karşılığı olmayan iki terim (`vitrinGezinme`, `panelAraclar`) elle yazılan
 * `i18n/sozluk/site-ek.ts`'tedir (`kabuk.` önekli). Her değerin iki dilde sözlükte dolu olduğunu, site-ek'te prototipte
 * var olan bir metnin yinelenmediğini `i18n/site-ek.test.ts` ölçer; üretilmiş sözlükten bir anahtar kalkarsa tsc kırmızıdır
 * (`dilden-metin.ts` anahtarı `Sozluk` türüyle okur).
 */
export const KABUK_ANAHTARLARI = {
  icerigeAtla: 'pn.icerige-gec',
  menu: 'pn.menu-kisa',
  vitrinGezinme: 'kabuk.vitrinGezinme',
  dilSecici: 'f.dil',
  panelGezinme: 'pn.menu',
  panelKirinti: 'tx.e_konumN',
  panelAraclar: 'kabuk.panelAraclar',
} as const

export type KabukAnahtari = (typeof KABUK_ANAHTARLARI)[keyof typeof KABUK_ANAHTARLARI]

/** Sözlük parçası: yalnız kabuğun anahtarları, hepsi isteğe bağlı. */
export type KabukMetni = Partial<Record<KabukAnahtari, string>>

/** Anahtarın çevirisi; yoksa ya da boşsa anahtarın kendisi (bkz. dosya başı). */
export function kabukMetni(metin: KabukMetni | undefined, anahtar: KabukAnahtari): string {
  const deger = metin?.[anahtar]
  return deger && deger.trim() !== '' ? deger : anahtar
}

/**
 * Panel modül menüsünün (DS `ModuleShell`) çizdiği anahtarlar; hepsi üretilmiş sözlükte (prototipin `pn.*`, `ks.*`, `t.*`).
 * Yalnız Dalga 1 yüzeyleri: modül menüsü, üst menü, telefon alt çubuğu, kısayol paneli. Tek kutu, bildirim, hesap, belge
 * sekmeleri ve yardım Dalga 2'dir; o gelince listeye kendi anahtarları eklenir. Listede olmayan anahtar ekranda
 * `⟦anahtar⟧` görünür. `ModuleShell`'in `pn.kapat`'ı prototip sözlüğünde yok: `modulMetniDilden` onu `t.kapat`'a bağlar.
 * `panel.test.tsx` eksik anahtarı ölçer. `modulMetniDilden` (dilden-metin.ts) okur.
 */
export const PANEL_MODUL_ANAHTARLARI = [
  'pn.moduller', 'pn.ac', 'pn.ust-diger', 'pn.yakinda', 'pn.plan', 'pn.plan-ac', 'pn.daha-fazla',
  'pn.alt-ana', 'pn.alt-menu', 'pn.isler', 'pn.menu-ac', 'pn.menu-katla', 'pn.menu-sabitle', 'pn.serit-ac',
  'pn.serit-daralt', 'pn.daralt', 'pn.siteyi-gor', 'pn.vitrin', 'pn.vitrin-don', 'pn.hesap-menu',
  'ks.baslik', 'ks.ara', 'ks.yeni', 'ks.liste-ara', 'ks.kaydet', 'ks.gez', 'ks.ac', 'ks.sec', 'ks.aralik', 'ks.sekme',
  'ks.komsu', 'ks.kapat', 'ks.yardim', 'ks.akis', 'ks.liste', 'ks.t-bosluk', 'ks.t-tik',
  't.kapat', 't.vazgec',
  // TSR-268: üst şeridin işlev yüzeyleri (tek kutu, + Yeni, bildirim, yardım, hesap, belge sekmeleri)
  'cp.ara', 'cp.baslik', 'cp.ipucu-ac', 'cp.ipucu-kapat', 'cp.ipucu-sec', 'cp.kapat', 'cp.kutu', 'cp.sonuc-yok', 'cp.yeni',
  'cp.yeni-yer-tutucu', 'cp.yer-tutucu', 'cp.g-sayfa', 'cp.g-olustur', 'cp.y-teklif', 'cp.y-siparis', 'cp.y-cari', 'cp.y-urun',
  'ks.ipucu-yeni', 'pn.alt-bildirim', 'pn.alt-yeni', 'pn.belgeler', 'pn.sekme-degisti', 'pn.sekme-diger', 'pn.sekme-gec',
  'pn.sekme-hepsi', 'pn.sekme-kapat', 'pn.sekme-oteki', 'pn.sekme-yan', 'pn.sekme-yok', 'pn.bildirim', 'pn.firma',
  'pn.abonelik', 'pn.kullanicilar', 'pn.cikis', 'bd.baslik', 'yd.baslik', 'yd.alt', 'yd.bos', 'pu.henuz-acik-degil',
  // TSR-268 kalan farklar: + Yeni listesinin 14 satırı (başlık ve açıklama), bildirim türleri, yardım ekleri, ERP ↔ Mağaza.
  'cp.g-kaydet', 'cp.y-satinalma', 'cp.y-stok-hareket', 'cp.y-servis', 'cp.y-gorusme', 'cp.y-not', 'cp.y-gorev', 'cp.y-fatura',
  'cp.y-alis', 'cp.y-tahsilat', 'cp.y-odeme', 'cp.a-teklif', 'cp.a-siparis', 'cp.a-satinalma', 'cp.a-stok-hareket', 'cp.a-servis',
  'cp.a-gorusme', 'cp.a-not', 'cp.a-gorev', 'cp.a-cari', 'cp.a-urun', 'cp.a-fatura', 'cp.a-alis', 'cp.a-tahsilat', 'cp.a-odeme',
  'bd.alt', 'bd.k-onay', 'bd.k-onay-sa', 'bd.k-gecen', 'bd.k-borc', 'bd.k-dolacak', 'bd.k-servis', 'bd.k-sevk', 'bd.k-kritik',
  'bd.k-butce', 'pn.kisayollar', 'yd.ara', 'pn.app-erp', 'pn.app-erp-a', 'pn.app-magaza', 'pn.app-magaza-a', 'pn.uygulamalar',
  'pn.uyg-degistir',
  // TSR-268 (prototip ölçüt): hesap menüsü (Ayarlar, Tablolar ferah ↔ sık, Yardım), Ctrl K "Eylemler" grubu, hesap menüsünden açılan bütün yardım konuları.
  'pn.ayarlar', 'pn.tablo-ferah', 'pn.tablo-sik', 'pn.yardim', 'cp.g-eylem', 'yd.tum', 'yd.tum-alt', 'yd.tum-ara', 'yd.bu-sayfa',
  // TSR-279: bildirimin satış sürümü türleri (12 tür; adlar site-ek sözlüğünde, listede yoksa tür çizilmez) ve "Bütün konular" boş hâli.
  'bd.k-gorev', 'bd.k-izlenen', 'bd.k-bekleyen', 'yd.tum-bos',
  // STS-143: hesap panelinin grup başlıkları (HESAP · GÖRÜNÜM · YARDIM · OTURUM).
  'pn.hg-hesap', 'pn.hg-gorunum', 'pn.hg-yardim', 'pn.hg-oturum',
  // STS-143: hesap panelinin başlığı (sitenin marka adı) ve alt satırı ("Panel").
  'ds.genel-kapak-ust', 'pn.panel',
] as const
