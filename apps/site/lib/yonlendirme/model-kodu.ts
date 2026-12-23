/**
 * KTL-241 (OPS onay 844): 15 Nimus/Nimax modelinde üretici ürün kodu değişti (2024 ve 2025 baskısı); model adresi `-p-<kod>` ile bittiği için adres de değişti.
 * Eski kodlu adres yeni adrese kalıcı 308 (TR ve EN, tek sıçrama). Elle yazılmış küçük küme: `harita.ts` üretilmiş dosyadır ve ALT-263/URN-157 kaynaklarına bağlıdır, bu satırlar o kaynaklarda yoktur.
 * `index.ts` bunu `YONLENDIRME_HARITASI`na ekler; üretilmiş harita (`ESKI_ADRES_HARITASI`) ve kapısı (INV-ADRES-HARITA-1) değişmez. Kapı: `model-kodu.test.ts`.
 * Hedef (yeni kodlu adres) tohumda (`tohum/adres.json`) vardır; eski kodlu adres tohumda ARTIK yoktur (aynı PR). Birleşme KTL-241 veri yazımından SONRA yapılır.
 */
export const MODEL_KODU_SATIRLARI: readonly (readonly [eski: string, yeni: string])[] = [
  ['/en/products/casals-nimax-1004-t4-55kw-centrifugal-fan-p-ave-nx10034250', '/en/products/casals-nimax-1004-t4-55kw-centrifugal-fan-p-ave-nx10044250'],
  ['/en/products/casals-nimax-314-t2-1-5kw-centrifugal-fan-p-ave-nx313290', '/en/products/casals-nimax-314-t2-1-5kw-centrifugal-fan-p-ave-nx314290'],
  ['/en/products/casals-nimax-354-t2-3kw-centrifugal-fan-p-ave-nx353290', '/en/products/casals-nimax-354-t2-3kw-centrifugal-fan-p-ave-nx3542100'],
  ['/en/products/casals-nimax-354-t4-0-37kw-centrifugal-fan-p-ave-nx353471', '/en/products/casals-nimax-354-t4-0-37kw-centrifugal-fan-p-ave-nx354471'],
  ['/en/products/casals-nimax-404-t2-5-5kw-centrifugal-fan-p-ave-nx4032112', '/en/products/casals-nimax-404-t2-5-5kw-centrifugal-fan-p-ave-nx4042132'],
  ['/en/products/casals-nimax-404-t4-0-55kw-centrifugal-fan-p-ave-nx403480', '/en/products/casals-nimax-404-t4-0-55kw-centrifugal-fan-p-ave-nx404480'],
  ['/en/products/casals-nimax-454-t2-11kw-centrifugal-fan-p-ave-nx4532132', '/en/products/casals-nimax-454-t2-11kw-centrifugal-fan-p-ave-nx4542160'],
  ['/en/products/casals-nimax-454-t4-1-1kw-centrifugal-fan-p-ave-nx453490', '/en/products/casals-nimax-454-t4-1-1kw-centrifugal-fan-p-ave-nx454490'],
  ['/en/products/casals-nimax-504-t2-15kw-centrifugal-fan-p-ave-nx5032160', '/en/products/casals-nimax-504-t2-15kw-centrifugal-fan-p-ave-nx5042160'],
  ['/en/products/casals-nimax-504-t4-2-2kw-centrifugal-fan-p-ave-nx503490', '/en/products/casals-nimax-504-t4-2-2kw-centrifugal-fan-p-ave-nx5044100'],
  ['/en/products/casals-nimax-564-t4-3kw-centrifugal-fan-p-ave-nx5634100', '/en/products/casals-nimax-564-t4-3kw-centrifugal-fan-p-ave-nx5644100'],
  ['/en/products/casals-nimax-634-t4-5-5kw-centrifugal-fan-p-ave-nx6334132', '/en/products/casals-nimax-634-t4-5-5kw-centrifugal-fan-p-ave-nx6344132'],
  ['/en/products/casals-nimax-804-t4-18-5kw-centrifugal-fan-p-ave-nx8034180', '/en/products/casals-nimax-804-t4-18-5kw-centrifugal-fan-p-ave-nx8044180'],
  ['/en/products/casals-nimax-904-t4-37kw-centrifugal-fan-p-ave-nx9034200', '/en/products/casals-nimax-904-t4-37kw-centrifugal-fan-p-ave-nx9044225'],
  ['/en/products/casals-nimus-561-t4-2-2kw-centrifugal-fan-p-ave-ns5624100', '/en/products/casals-nimus-561-t4-2-2kw-centrifugal-fan-p-ave-ns5614100'],
  ['/tr/urunler/casals-nimax-1004-t4-55kw-radyal-fan-p-ave-nx10034250', '/tr/urunler/casals-nimax-1004-t4-55kw-radyal-fan-p-ave-nx10044250'],
  ['/tr/urunler/casals-nimax-314-t2-1-5kw-radyal-fan-p-ave-nx313290', '/tr/urunler/casals-nimax-314-t2-1-5kw-radyal-fan-p-ave-nx314290'],
  ['/tr/urunler/casals-nimax-354-t2-3kw-radyal-fan-p-ave-nx353290', '/tr/urunler/casals-nimax-354-t2-3kw-radyal-fan-p-ave-nx3542100'],
  ['/tr/urunler/casals-nimax-354-t4-0-37kw-radyal-fan-p-ave-nx353471', '/tr/urunler/casals-nimax-354-t4-0-37kw-radyal-fan-p-ave-nx354471'],
  ['/tr/urunler/casals-nimax-404-t2-5-5kw-radyal-fan-p-ave-nx4032112', '/tr/urunler/casals-nimax-404-t2-5-5kw-radyal-fan-p-ave-nx4042132'],
  ['/tr/urunler/casals-nimax-404-t4-0-55kw-radyal-fan-p-ave-nx403480', '/tr/urunler/casals-nimax-404-t4-0-55kw-radyal-fan-p-ave-nx404480'],
  ['/tr/urunler/casals-nimax-454-t2-11kw-radyal-fan-p-ave-nx4532132', '/tr/urunler/casals-nimax-454-t2-11kw-radyal-fan-p-ave-nx4542160'],
  ['/tr/urunler/casals-nimax-454-t4-1-1kw-radyal-fan-p-ave-nx453490', '/tr/urunler/casals-nimax-454-t4-1-1kw-radyal-fan-p-ave-nx454490'],
  ['/tr/urunler/casals-nimax-504-t2-15kw-radyal-fan-p-ave-nx5032160', '/tr/urunler/casals-nimax-504-t2-15kw-radyal-fan-p-ave-nx5042160'],
  ['/tr/urunler/casals-nimax-504-t4-2-2kw-radyal-fan-p-ave-nx503490', '/tr/urunler/casals-nimax-504-t4-2-2kw-radyal-fan-p-ave-nx5044100'],
  ['/tr/urunler/casals-nimax-564-t4-3kw-radyal-fan-p-ave-nx5634100', '/tr/urunler/casals-nimax-564-t4-3kw-radyal-fan-p-ave-nx5644100'],
  ['/tr/urunler/casals-nimax-634-t4-5-5kw-radyal-fan-p-ave-nx6334132', '/tr/urunler/casals-nimax-634-t4-5-5kw-radyal-fan-p-ave-nx6344132'],
  ['/tr/urunler/casals-nimax-804-t4-18-5kw-radyal-fan-p-ave-nx8034180', '/tr/urunler/casals-nimax-804-t4-18-5kw-radyal-fan-p-ave-nx8044180'],
  ['/tr/urunler/casals-nimax-904-t4-37kw-radyal-fan-p-ave-nx9034200', '/tr/urunler/casals-nimax-904-t4-37kw-radyal-fan-p-ave-nx9044225'],
  ['/tr/urunler/casals-nimus-561-t4-2-2kw-radyal-fan-p-ave-ns5624100', '/tr/urunler/casals-nimus-561-t4-2-2kw-radyal-fan-p-ave-ns5614100'],
]
