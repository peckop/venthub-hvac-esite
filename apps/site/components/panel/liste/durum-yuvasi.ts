import { createContext } from 'react'

/**
 * Liste sayfası kabuğunun (`ListeSayfasi`) kayıt sayısı yuvası (ALT-476). Telefonda (< 768) kayıt sayısı, prototipte (PanelShell `durum`) başlığın alt yazısının hemen altında durur;
 * yazıyı liste çekirdeği bilir, yeri sayfa kabuğu bilir. Çekirdek `yaz` ile metni gönderir, kabuk alt yazının altına çizer. Kabuk yoksa (bağlam `null`) çekirdek sayıyı
 * araç çubuğunda bırakır (eski yer).
 */
export interface ListeDurumYuvasi {
  /** Boş dizgi satırı kaldırır. Kimlik kararlıdır (çekirdek efekt bağımlılığında kullanır). */
  readonly yaz: (metin: string) => void
}

export const ListeDurumYuvasiBaglam = createContext<ListeDurumYuvasi | null>(null)
