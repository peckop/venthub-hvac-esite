/**
 * İki kabuk (plan §2.4). Korunan sözleşme: `SiteShell` ve `PanelShell` adları, `{ children }` imzası (README parça
 * tablosu); rota düzenleri bu iki adı buradan içe aktarır. Dalga 0 parça F ile içleri doldu; ek prop'ların hepsi
 * isteğe bağlıdır, `<SiteShell>{...}</SiteShell>` çağrıları değişmeden çalışır.
 */
export { PanelShell, type PanelShellProps } from './panel-shell'
export type { PanelMenuOge, PanelModul, PanelModulKaydi } from './panel-modul'
export { SiteShell, type SiteShellProps } from './site-shell'
export { KABUK_ANAHTARLARI, kabukMetni, type KabukAnahtari, type KabukMetni } from './metin'
/* ALT-375: düzenlerin kullandığı ad sunucu sarmalayıcıdır (bant statik HTML'de gelir, kayıtlı ziyaretçide ilk boyamadan önce gizlenir); istemci bileşeni './cerez-bandi'dedir. */
export { CerezBandiKok as CerezBandi } from './cerez-bandi-kok'
export type { CerezBandiProps } from './cerez-bandi'
export { KabukListesiSaglayici, type KabukListesi } from './liste-saglayici'
export { KabukKiyasSaglayici, type KabukKiyasi, type KiyasBilgi, type KiyasOge } from './kiyas-saglayici'
