import { notFound } from 'next/navigation'

/**
 * Panel kapısı (plan §2.10). İskelette KAPALI: her çağrı 404 verir. Oturum ve `app_metadata` rolü okuması
 * Dalga 0 parça G'dir; o gelene kadar panel rotası kimseye açılmaz (açık saplama birleşirse panel herkese açılırdı).
 * Dönüş tipi `never` değil `Promise<void>`: parça G aynı imzayla geçişe izin verecek.
 */
export async function panelKapisi(): Promise<void> {
  notFound()
}
