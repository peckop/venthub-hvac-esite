'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import * as Dialog from '@radix-ui/react-dialog'
import { Loader2, Save, X } from 'lucide-react'
import React, { useEffect, useState } from 'react'
import type { FieldErrors } from 'react-hook-form'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { useRole } from '@/hooks/useRole'
import { useI18n } from '@/i18n/I18nProvider'
import { AdminPermissionError, mutateWithAudit } from '@/lib/admin/mutateWithAudit'
import { supabaseBrowserClient as supabase } from '@/lib/supabase/client'
import { toSupabaseJsonNesne } from '@/lib/type-converters'

import {
  adminButtonPrimaryClass,
  adminInputClass,
  adminSettingsLabelClass,
} from '../../../utils/adminUi'
import { useConfirm } from '../overlay/ConfirmProvider'

// --- Şema + tip + form-varsayılanı (SSOT bu modülde; view bu tipi/const'u import eder) ---
// UYARI: bu değerler YALNIZ formun başlangıç değerleridir — motor/servislere (lib/services/pricing.service.ts) BAĞLANMAZ.

export const PRICING_CURRENCY_OPTIONS = ['TRY', 'EUR', 'USD'] as const
export type PricingCurrencyCode = (typeof PRICING_CURRENCY_OPTIONS)[number]

// i18n şema fabrikası (ProductFormModal deseni): mesajlar aktif dilden gelir.
export const buildPricingSettingsSchema = (t: (key: string) => string) => {
  const v = (key: string) => t(`admin.pricing.settings.validation.${key}`)
  return z.object({
    base_currency: z.literal('TRY'),
    enabled_currencies: z
      .array(z.enum(PRICING_CURRENCY_OPTIONS))
      .min(1, v('atLeastOneCurrency'))
      .refine((arr) => arr.includes('TRY'), { message: v('tryRequired') }),
    default_vat_rate_pct: z
      .coerce.number({ error: v('invalidNumber') })
      .min(0, v('vatRange'))
      .max(100, v('vatRange')),
    default_price_is_vat_inclusive: z.boolean(),
    default_round_to: z
      .coerce.number({ error: v('invalidNumber') })
      .gt(0, v('positiveNumber')),
    default_charm_ending: z.preprocess((val) => {
      if (val === '' || val === null || val === undefined) return null
      const num = typeof val === 'number' ? val : Number(val)
      return Number.isNaN(num) ? val : num
    }, z.number({ error: v('invalidNumber') }).gte(0, v('charmRange')).lt(1, v('charmRange')).nullable()),
    display_spread_pct: z
      .coerce.number({ error: v('invalidNumber') })
      .min(-50, v('spreadRange'))
      .max(50, v('spreadRange')),
  })
}

// Tip/SSOT örneği (mesajsız — yalnız tip çıkarımı ve dış tüketiciler için)
export const pricingSettingsSchema = buildPricingSettingsSchema((key) => key)

export type PricingSettingsValues = z.infer<typeof pricingSettingsSchema>
// zod 4 + resolvers 5: form alanları GİRDİ tipiyle (coerce/preprocess öncesi), gönderilen değer ÇIKTI tipiyle tanımlanır.
type PricingSettingsInput = z.input<typeof pricingSettingsSchema>

export const DEFAULT_PRICING_SETTINGS: PricingSettingsValues = {
  base_currency: 'TRY',
  enabled_currencies: ['TRY'],
  default_vat_rate_pct: 20,
  default_price_is_vat_inclusive: false,
  default_round_to: 0.01,
  default_charm_ending: null,
  display_spread_pct: 0,
}

/* ---------------------------------------------------------------------------
 * ALAN SEVİYESİ HATA GERİ BİLDİRİMİ (cetvel `docs/standards/admin-design-standard.md` §4.6)
 *
 * Hata, oluştuğu girdinin YANINDA durur — toast kaybolur, bu satır kalmaz.
 * `aria-invalid` + `aria-describedby` bağı, ekran okuyucu kullanıcısının bozuk
 * alana odaklandığında hatayı DUYMASINI sağlar; toast bu bağı KURAMAZ.
 * Renk tek başına taşıyıcı değildir (WCAG 1.4.1): asıl sinyal mesajın METNİ.
 * ------------------------------------------------------------------------- */

/** Girdinin hemen altındaki hata satırı. Hata yoksa DOM'a hiçbir şey basmaz. */
const FieldError: React.FC<{ id: string; message?: string }> = ({ id, message }) =>
  message ? (
    <p id={id} role="alert" className="mt-1 text-xs font-bold tracking-tighter text-admin-danger">
      {message}
    </p>
  ) : null

/** Submit'te odak taşınacak alanların DOM sırası (yukarıdan aşağı). */
const FIELD_FOCUS_ORDER: { name: keyof PricingSettingsInput; id: string }[] = [
  // Para birimi grubunda TRY kapatılamaz → odak ilk DEĞİŞTİRİLEBİLİR kutuya gider.
  { name: 'enabled_currencies', id: 'pricing-settings-currency-EUR' },
  { name: 'default_vat_rate_pct', id: 'pricing-settings-vat-rate' },
  { name: 'default_round_to', id: 'pricing-settings-round-to' },
  { name: 'default_charm_ending', id: 'pricing-settings-charm-ending' },
  { name: 'display_spread_pct', id: 'pricing-settings-display-spread' },
]

/** İlk bozuk alana odak (`shouldFocusError:false` — sıra DETERMİNİSTİK olsun diye). */
function focusFirstInvalid(errs: FieldErrors<PricingSettingsInput>): void {
  const first = FIELD_FOCUS_ORDER.find(({ name }) => errs[name])
  if (!first) return
  document.getElementById(first.id)?.focus()
}

interface PricingSettingsFormModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialValues: PricingSettingsValues | null
  onSuccess: () => void
}

const PricingSettingsFormModal: React.FC<PricingSettingsFormModalProps> = ({
  open,
  onOpenChange,
  initialValues,
  onSuccess,
}) => {
  const { t } = useI18n()
  const confirm = useConfirm()
  const { canWrite } = useRole()
  const hasWriteAccess = canWrite('pricing')
  const [saving, setSaving] = useState(false)

  const schema = React.useMemo(() => buildPricingSettingsSchema(t), [t])
  const form = useForm<PricingSettingsInput, unknown, PricingSettingsValues>({
    resolver: zodResolver(schema),
    // Odak sırasını biz yönetiyoruz (bkz. focusFirstInvalid).
    shouldFocusError: false,
    defaultValues: initialValues || DEFAULT_PRICING_SETTINGS,
  })

  /** Hata mesajını string olarak çeker (`any` YOK). */
  const fieldError = (name: keyof PricingSettingsInput): string | undefined => {
    const message = form.formState.errors[name]?.message
    return typeof message === 'string' ? message : undefined
  }

  // Modal açıldığında / değerler değiştiğinde formu doldur
  useEffect(() => {
    if (open) {
      form.reset(initialValues || DEFAULT_PRICING_SETTINGS)
    }
  }, [open, initialValues, form])

  /**
   * Kirli-form guard'i — window.confirm yerine ConfirmDialog (cetvel §4.7).
   * Kapatma AKISI DEGISTI: eskiden confirm senkron blokluyordu; artik kapatma
   * ISTEGI once yakalanir, onay beklenir, ancak onaylanirsa gercekten kapatilir.
   * Degisiklikleri atmak GERI ALINAMAZ -> tone:'danger'.
   */
  const handleClose = async () => {
    if (!form.formState.isDirty) {
      onOpenChange(false)
      return
    }
    const ok = await confirm({
      description: t('admin.pricing.settings.unsavedChangesConfirm'),
      confirmLabel: t('admin.confirm.discardChanges'),
      tone: 'danger',
    })
    if (ok) onOpenChange(false)
  }

  const handleOpenChange = (openVal: boolean) => {
    if (!openVal) {
      handleClose()
    } else {
      onOpenChange(true)
    }
  }

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (form.formState.isDirty) {
        e.preventDefault()
        e.returnValue = ''
        return ''
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [form.formState.isDirty])

  const enabledCurrencies = form.watch('enabled_currencies') || []

  const toggleCurrency = (code: PricingCurrencyCode) => {
    if (code === 'TRY') return // taban para birimi kapatılamaz
    const current = form.getValues('enabled_currencies') || []
    const next = current.includes(code)
      ? current.filter((c) => c !== code)
      : [...current, code]
    form.setValue('enabled_currencies', next, { shouldDirty: true, shouldValidate: true })
  }

  const onSubmit = async (values: PricingSettingsValues) => {
    setSaving(true)

    try {
      const { data: authData } = await supabase.auth.getUser()
      const userId = authData.user?.id || null
      // base_currency her zaman sabit — form dışı zorlanır
      const payload: PricingSettingsValues = { ...values, base_currency: 'TRY' }

      await mutateWithAudit(supabase, {
        resource: 'pricing',
        canWrite: hasWriteAccess,
        action: 'UPDATE',
        rowPk: 'pricing',
        before: initialValues,
        after: payload,
        fn: async () => {
          const { error } = await supabase
            .from('site_settings')
            .upsert({
              key: 'pricing',
              value: toSupabaseJsonNesne(payload),
              updated_by: userId,
              updated_at: new Date().toISOString(),
            })
          if (error) throw error
        },
      })

      toast.success(t('admin.pricing.settings.saveSuccess'))
      onSuccess()
      onOpenChange(false)
    } catch (e: unknown) {
      console.error('Save pricing settings error:', e)
      const msg =
        e instanceof AdminPermissionError
          ? t('admin.pricing.common.noPermission')
          : e instanceof Error
          ? e.message
          : t('admin.pricing.settings.saveError')
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/60 z-modal" />
        <Dialog.Content
          // Radix `aria-modal` BASMIYOR (dist dogrulandi) -> elle veriliyor (cetvel §4.8).
          aria-modal="true" className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-2xl bg-admin-bg border border-admin-border rounded-admin-lg shadow-admin-lg z-modal flex flex-col overflow-hidden max-h-90vh">
          <div className="p-6 border-b border-admin-border flex items-center justify-between bg-admin-surface-2">
            <div>
              <Dialog.Title className="text-xl font-bold text-admin-fg tracking-tight">
                {t('admin.pricing.settings.defaultsCardTitle')}
              </Dialog.Title>
              <Dialog.Description className="text-sm text-admin-fg-muted mt-1">
                {t('admin.pricing.settings.formDesc')}
              </Dialog.Description>
            </div>
            <Dialog.Close className="p-2 rounded-admin-md hover:bg-admin-surface-3 transition-colors text-admin-fg-muted hover:text-admin-fg">
              <X size={20} />
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
            <form
              id="pricing-settings-modal-form"
              onSubmit={form.handleSubmit(onSubmit, focusFirstInvalid)}
              className="space-y-6"
            >
              {/* Taban Para Birimi — salt-okunur */}
              <div className="space-y-2">
                <label className={adminSettingsLabelClass}>{t('admin.pricing.settings.baseCurrencyLabel')}</label>
                <div className="flex items-center gap-3 p-4 rounded-admin-lg bg-admin-surface-2 border border-admin-border">
                  <span className="px-3 py-1 rounded-admin-md bg-admin-accent-weak border border-admin-accent/30 text-admin-accent text-sm font-semibold">
                    {DEFAULT_PRICING_SETTINGS.base_currency}
                  </span>
                  <span className="text-xs font-bold text-admin-fg-muted">
                    {t('admin.pricing.settings.baseCurrencyReadonlyNote')}
                  </span>
                </div>
              </div>

              {/* Etkin Para Birimleri */}
              <div className="space-y-2">
                <label className={adminSettingsLabelClass}>{t('admin.pricing.settings.enabledCurrenciesLabel')}</label>
                <p className="text-xs font-bold text-admin-fg-muted leading-relaxed">
                  {t('admin.pricing.settings.enabledCurrenciesDesc')}
                </p>
                <div className="flex flex-wrap gap-3">
                  {PRICING_CURRENCY_OPTIONS.map((code) => {
                    const checked = enabledCurrencies.includes(code)
                    const disabled = code === 'TRY'
                    const groupError = fieldError('enabled_currencies')
                    return (
                      <label
                        key={code}
                        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-admin-accent-weak border-admin-accent/30 text-admin-accent'
                            : 'bg-admin-surface-2 border-admin-border text-admin-fg-muted hover:border-admin-border'
                        } ${disabled ? 'cursor-not-allowed opacity-80' : ''}${
                          groupError ? ' !border-admin-danger' : ''
                        }`}
                      >
                        {/* Grup hatası: bağ HER kutuya verilir — ekran okuyucu hangi kutuya
                            odaklanırsa odaklansın hatayı duyar (grup üstündeki tek bağ duyulmaz). */}
                        <input
                          id={`pricing-settings-currency-${code}`}
                          type="checkbox"
                          className="w-4 h-4 rounded border-admin-border bg-transparent text-admin-accent focus-visible:ring-admin-accent/30"
                          checked={checked}
                          disabled={disabled}
                          aria-invalid={groupError ? true : undefined}
                          aria-describedby={groupError ? 'pricing-settings-currencies-error' : undefined}
                          onChange={() => toggleCurrency(code)}
                        />
                        <span className="text-sm font-semibold">{code}</span>
                      </label>
                    )
                  })}
                </div>
                <FieldError
                  id="pricing-settings-currencies-error"
                  message={fieldError('enabled_currencies')}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Varsayılan KDV Oranı */}
                <div className="space-y-2">
                  <label htmlFor="pricing-settings-vat-rate" className={adminSettingsLabelClass}>{t('admin.pricing.settings.defaultVatRatePctLabel')}</label>
                  <input
                    id="pricing-settings-vat-rate"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    className={`${adminInputClass}${fieldError('default_vat_rate_pct') ? ' !border-admin-danger' : ''}`}
                    {...form.register('default_vat_rate_pct')}
                    aria-invalid={fieldError('default_vat_rate_pct') ? true : undefined}
                    aria-describedby={
                      fieldError('default_vat_rate_pct') ? 'pricing-settings-vat-rate-error' : undefined
                    }
                  />
                  <FieldError
                    id="pricing-settings-vat-rate-error"
                    message={fieldError('default_vat_rate_pct')}
                  />
                </div>

                {/* Varsayılan Yuvarlama Birimi */}
                <div className="space-y-2">
                  <label htmlFor="pricing-settings-round-to" className={adminSettingsLabelClass}>{t('admin.pricing.settings.defaultRoundToLabel')}</label>
                  <input
                    id="pricing-settings-round-to"
                    type="number"
                    step="0.01"
                    min="0.01"
                    className={`${adminInputClass}${fieldError('default_round_to') ? ' !border-admin-danger' : ''}`}
                    {...form.register('default_round_to')}
                    aria-invalid={fieldError('default_round_to') ? true : undefined}
                    aria-describedby={
                      fieldError('default_round_to') ? 'pricing-settings-round-to-error' : undefined
                    }
                    placeholder="0.01"
                  />
                  <p className="text-xs font-bold text-admin-fg-muted leading-relaxed">
                    {t('admin.pricing.settings.defaultRoundToDesc')}
                  </p>
                  <FieldError
                    id="pricing-settings-round-to-error"
                    message={fieldError('default_round_to')}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Varsayılan Charm Kuyruğu */}
                <div className="space-y-2">
                  <label htmlFor="pricing-settings-charm-ending" className={adminSettingsLabelClass}>{t('admin.pricing.settings.defaultCharmEndingLabel')}</label>
                  <input
                    id="pricing-settings-charm-ending"
                    type="text"
                    inputMode="decimal"
                    className={`${adminInputClass}${fieldError('default_charm_ending') ? ' !border-admin-danger' : ''}`}
                    {...form.register('default_charm_ending')}
                    aria-invalid={fieldError('default_charm_ending') ? true : undefined}
                    aria-describedby={
                      fieldError('default_charm_ending') ? 'pricing-settings-charm-ending-error' : undefined
                    }
                    placeholder={t('admin.pricing.settings.defaultCharmEndingNone')}
                  />
                  <p className="text-xs font-bold text-admin-fg-muted leading-relaxed">
                    {t('admin.pricing.settings.defaultCharmEndingDesc')}
                  </p>
                  <FieldError
                    id="pricing-settings-charm-ending-error"
                    message={fieldError('default_charm_ending')}
                  />
                </div>

                {/* Gösterim Spread */}
                <div className="space-y-2">
                  <label htmlFor="pricing-settings-display-spread" className={adminSettingsLabelClass}>{t('admin.pricing.settings.displaySpreadPctLabel')}</label>
                  <input
                    id="pricing-settings-display-spread"
                    type="number"
                    step="0.01"
                    min="-50"
                    max="50"
                    className={`${adminInputClass}${fieldError('display_spread_pct') ? ' !border-admin-danger' : ''}`}
                    {...form.register('display_spread_pct')}
                    aria-invalid={fieldError('display_spread_pct') ? true : undefined}
                    aria-describedby={
                      fieldError('display_spread_pct') ? 'pricing-settings-display-spread-error' : undefined
                    }
                  />
                  <p className="text-xs font-bold text-admin-fg-muted leading-relaxed">
                    {t('admin.pricing.settings.displaySpreadPctDesc')}
                  </p>
                  <FieldError
                    id="pricing-settings-display-spread-error"
                    message={fieldError('display_spread_pct')}
                  />
                </div>
              </div>

              {/* Varsayılan Fiyat KDV Dahil mi */}
              <div className="space-y-2">
                <label className={adminSettingsLabelClass}>{t('admin.pricing.settings.defaultPriceIsVatInclusiveLabel')}</label>
                <label className="flex items-start gap-4 p-4 rounded-admin-lg bg-admin-surface-2 border border-admin-border cursor-pointer group hover:border-admin-border transition-colors">
                  <input
                    type="checkbox"
                    className="mt-1 w-5 h-5 rounded-admin-md border-admin-border bg-transparent text-admin-accent focus-visible:ring-admin-accent/30 transition-colors"
                    {...form.register('default_price_is_vat_inclusive')}
                  />
                  <div className="space-y-1">
                    <span className="block text-sm font-semibold text-admin-fg group-hover:text-admin-accent transition-colors">
                      {t('admin.pricing.settings.defaultPriceIsVatInclusiveLabel')}
                    </span>
                    <span className="block text-xs font-bold text-admin-fg-muted leading-relaxed">
                      {t('admin.pricing.settings.defaultPriceIsVatInclusiveDesc')}
                    </span>
                  </div>
                </label>
              </div>
            </form>
          </div>

          <div className="p-6 border-t border-admin-border flex items-center justify-between bg-admin-surface-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-6 py-3 text-xs font-bold text-admin-fg-muted hover:text-admin-fg transition-colors"
            >
              {t('admin.common.cancel')}
            </button>
            <button
              type="submit"
              form="pricing-settings-modal-form"
              disabled={saving || !hasWriteAccess}
              className={`${adminButtonPrimaryClass} flex items-center gap-2 group`}
            >
              {saving ? (
                <Loader2 className="animate-spin" size={16} />
              ) : (
                <Save size={16} className="group-hover:-translate-y-px transition-transform" />
              )}
              {t('admin.common.saveChanges')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export default PricingSettingsFormModal
