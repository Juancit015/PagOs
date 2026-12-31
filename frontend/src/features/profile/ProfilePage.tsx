import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { type ChangeEvent, useEffect, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { apiErrorMessage } from '../../shared/api/client'
import { Alert } from '../../shared/ui/Alert'
import { PasswordInput } from '../../shared/ui/PasswordInput'
import PasswordRequirements from '../../shared/ui/PasswordRequirements'
import SelectMenu, { type SelectOption } from '../../shared/ui/SelectMenu'
import {
  dangerButtonClass,
  errorClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../../shared/ui/styles'
import { changePassword } from '../auth/api'
import { evaluatePasswordRequirements, newPasswordSchema } from '../auth/passwordPolicy'
import { useAuth } from '../auth/useAuth'
import {
  avatarUrl,
  deleteAvatar,
  fetchCurrencies,
  fetchOccupations,
  updateProfile,
  uploadAvatar,
  type ProfileUpdateInput,
} from './api'
import {
  ALLOWED_AVATAR_TYPES,
  LOCALE_OPTIONS,
  MAX_AVATAR_BYTES,
  TIMEZONE_OPTIONS,
} from './options'

const profileSchema = z
  .object({
    display_name: z
      .string()
      .min(1, 'El nombre visible es obligatorio.')
      .max(60, 'El nombre no puede superar 60 caracteres.'),
    bio: z.string().max(300, 'La descripción no puede superar 300 caracteres.'),
    occupation: z.string().min(1, 'Elige tu oficio.'),
    occupation_custom: z
      .string()
      .max(60, 'El detalle del oficio no puede superar 60 caracteres.'),
    currency_code: z.string().min(3, 'Elige una moneda.'),
    timezone: z.string().min(1, 'Elige tu zona horaria.'),
    locale: z.string().min(2, 'Elige tu idioma.'),
  })
  .superRefine((values, ctx) => {
    if (values.occupation === 'Otro' && !values.occupation_custom.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['occupation_custom'],
        message: 'Especifica tu oficio cuando eliges «Otro».',
      })
    }
  })

type ProfileFormValues = z.infer<typeof profileSchema>

const passwordSchema = z
  .object({
    current_password: z.string().min(1, 'Ingresa tu contraseña actual.'),
    new_password: newPasswordSchema('La nueva contraseña'),
    confirm_password: z.string().min(1, 'Repite la nueva contraseña.'),
  })
  .refine((values) => values.new_password === values.confirm_password, {
    message: 'Las contraseñas nuevas no coinciden.',
    path: ['confirm_password'],
  })

type PasswordFormValues = z.infer<typeof passwordSchema>

export default function ProfilePage() {
  const { user, applyProfile } = useAuth()
  const profile = user?.profile

  const [profileNotice, setProfileNotice] = useState<string | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [avatarNotice, setAvatarNotice] = useState<string | null>(null)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const avatarInputRef = useRef<HTMLInputElement | null>(null)

  const occupationsQuery = useQuery({
    queryKey: ['meta', 'occupations'],
    queryFn: fetchOccupations,
    staleTime: 5 * 60_000,
  })
  const currenciesQuery = useQuery({
    queryKey: ['meta', 'currencies'],
    queryFn: fetchCurrencies,
    staleTime: 5 * 60_000,
  })

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      display_name: profile?.display_name ?? '',
      bio: profile?.bio ?? '',
      occupation: profile?.occupation ?? 'Profesional independiente',
      occupation_custom: profile?.occupation_custom ?? '',
      currency_code: profile?.currency_code ?? 'USD',
      timezone: profile?.timezone ?? 'America/Lima',
      locale: profile?.locale ?? 'es',
    },
  })

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      current_password: '',
      new_password: '',
      confirm_password: '',
    },
  })

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview)
    }
  }, [avatarPreview])

  const occupation = useWatch({ control: profileForm.control, name: 'occupation' })
  const bioValue = useWatch({ control: profileForm.control, name: 'bio' })
  const bioLength = (bioValue ?? '').length
  const newPasswordValue = useWatch({ control: passwordForm.control, name: 'new_password' })
  const confirmPasswordValue = useWatch({
    control: passwordForm.control,
    name: 'confirm_password',
  })
  const passwordRequirements = evaluatePasswordRequirements(
    newPasswordValue ?? '',
    confirmPasswordValue ?? '',
  )

  const updateMutation = useMutation({
    mutationFn: updateProfile,
    onSuccess: (updated) => {
      applyProfile(updated)
      setProfileError(null)
      setProfileNotice('Perfil guardado correctamente.')
      profileForm.reset({
        display_name: updated.display_name,
        bio: updated.bio ?? '',
        occupation: updated.occupation,
        occupation_custom: updated.occupation_custom ?? '',
        currency_code: updated.currency_code,
        timezone: updated.timezone,
        locale: updated.locale,
      })
    },
    onError: (error) => {
      setProfileNotice(null)
      setProfileError(
        apiErrorMessage(error, 'No se pudo guardar el perfil. Inténtalo de nuevo.'),
      )
    },
  })

  const uploadAvatarMutation = useMutation({
    mutationFn: uploadAvatar,
    onSuccess: (updated) => {
      applyProfile(updated)
      setAvatarFile(null)
      setAvatarPreview(null)
      setAvatarError(null)
      setAvatarNotice('Foto de perfil actualizada.')
      if (avatarInputRef.current) avatarInputRef.current.value = ''
    },
    onError: (error) => {
      setAvatarNotice(null)
      setAvatarError(
        apiErrorMessage(error, 'No se pudo subir la foto. Inténtalo de nuevo.'),
      )
    },
  })

  const deleteAvatarMutation = useMutation({
    mutationFn: async () => {
      await deleteAvatar()
      if (user && profile) {
        applyProfile({ ...profile, has_avatar: false })
      }
    },
    onSuccess: () => {
      setAvatarFile(null)
      setAvatarPreview(null)
      setAvatarError(null)
      setAvatarNotice('Foto de perfil eliminada.')
      if (avatarInputRef.current) avatarInputRef.current.value = ''
    },
    onError: (error) => {
      setAvatarNotice(null)
      setAvatarError(
        apiErrorMessage(error, 'No se pudo quitar la foto. Inténtalo de nuevo.'),
      )
    },
  })

  const passwordMutation = useMutation({
    mutationFn: changePassword,
    onSuccess: () => {
      passwordForm.reset({
        current_password: '',
        new_password: '',
        confirm_password: '',
      })
      setPasswordError(null)
      setPasswordNotice('Contraseña actualizada correctamente.')
    },
    onError: (error) => {
      setPasswordNotice(null)
      setPasswordError(
        apiErrorMessage(error, 'No se pudo cambiar la contraseña. Inténtalo de nuevo.'),
      )
    },
  })

  if (!user || !profile) {
    return null
  }

  const occupations = occupationsQuery.data?.items ?? []
  const occupationOptions: SelectOption[] = (
    occupations.includes(profile.occupation)
      ? occupations
      : [profile.occupation, ...occupations]
  ).map((item) => ({ value: item, label: item }))
  const currencies = currenciesQuery.data?.items ?? []
  const currencyOptions: SelectOption[] =
    currencies.length === 0
      ? [{ value: profile.currency_code, label: profile.currency_code }]
      : currencies.map((currency) => ({
          value: currency.code,
          label: `${currency.code} · ${currency.name} (${currency.symbol})`,
        }))
  const timezoneOptions = TIMEZONE_OPTIONS.some((option) => option.value === profile.timezone)
    ? TIMEZONE_OPTIONS
    : [
        { value: profile.timezone, label: profile.timezone },
        ...TIMEZONE_OPTIONS,
      ]
  const currentAvatarSrc = avatarPreview ?? (profile.has_avatar ? avatarUrl(profile) : null)
  const initials = profile.display_name.trim().slice(0, 1).toUpperCase() || 'P'

  const onSaveProfile = profileForm.handleSubmit((values) => {
    setProfileNotice(null)
    setProfileError(null)
    const payload: ProfileUpdateInput = {
      display_name: values.display_name.trim(),
      bio: values.bio.trim() || null,
      occupation: values.occupation,
      occupation_custom:
        values.occupation === 'Otro' ? values.occupation_custom.trim() : null,
      currency_code: values.currency_code,
      timezone: values.timezone,
      locale: values.locale,
    }
    updateMutation.mutate(payload)
  })

  const onChooseAvatar = (event: ChangeEvent<HTMLInputElement>) => {
    setAvatarNotice(null)
    setAvatarError(null)
    const file = event.target.files?.[0] ?? null
    if (!file) {
      setAvatarFile(null)
      setAvatarPreview(null)
      return
    }
    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      setAvatarFile(null)
      setAvatarPreview(null)
      setAvatarError('La foto debe ser JPEG, PNG o WebP.')
      return
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarFile(null)
      setAvatarPreview(null)
      setAvatarError('La foto no puede superar 2 MB.')
      return
    }
    setAvatarPreview(URL.createObjectURL(file))
    setAvatarFile(file)
  }

  const onUploadAvatar = () => {
    if (!avatarFile) return
    setAvatarNotice(null)
    setAvatarError(null)
    uploadAvatarMutation.mutate(avatarFile)
  }

  const onRemoveAvatar = () => {
    setAvatarNotice(null)
    setAvatarError(null)
    deleteAvatarMutation.mutate()
  }

  const onChangePassword = passwordForm.handleSubmit((values) => {
    setPasswordNotice(null)
    setPasswordError(null)
    passwordMutation.mutate({
      current_password: values.current_password,
      new_password: values.new_password,
    })
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tu perfil</h1>
        <p className="mt-1 text-sm text-slate-600">
          Personaliza cómo te mostramos y la moneda con la que registras tus ingresos.
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-slate-900">Datos personales</h2>
        <p className="mt-1 text-sm text-slate-600">
          Tu foto es privada: solo se muestra en tu propia sesión.
        </p>

        <div className="mt-4 flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:gap-5">
          <div className="flex items-center gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-50 text-xl font-bold text-emerald-700">
              {currentAvatarSrc ? (
                <img
                  src={currentAvatarSrc}
                  alt="Vista previa de tu foto de perfil"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span aria-label="Avatar con inicial">{initials}</span>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="avatar-input" className={secondaryButtonClass + ' cursor-pointer'}>
                Elegir foto
              </label>
              <input
                ref={avatarInputRef}
                id="avatar-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={onChooseAvatar}
              />
              {avatarFile && (
                <button
                  type="button"
                  className={primaryButtonClass}
                  onClick={onUploadAvatar}
                  disabled={uploadAvatarMutation.isPending}
                >
                  {uploadAvatarMutation.isPending ? 'Subiendo…' : 'Subir foto'}
                </button>
              )}
              {profile.has_avatar && (
                <button
                  type="button"
                  className={dangerButtonClass}
                  onClick={onRemoveAvatar}
                  disabled={deleteAvatarMutation.isPending}
                >
                  {deleteAvatarMutation.isPending ? 'Quitando…' : 'Quitar foto'}
                </button>
              )}
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-2 border-t border-slate-200 pt-4 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
            {avatarNotice && <Alert tone="success">{avatarNotice}</Alert>}
            {avatarError && <Alert tone="error">{avatarError}</Alert>}
            <p className="text-sm leading-relaxed text-slate-600">
              Al guardar, la foto se recorta a un cuadrado de 512×512 y se limpia de
              metadatos como la ubicación o la cámara.
            </p>
            <p className="text-xs text-slate-500">JPEG, PNG o WebP. Máximo 2 MB.</p>
          </div>
        </div>

        <form className="mt-5 space-y-4 border-t border-slate-100 pt-5" onSubmit={onSaveProfile} noValidate>
          {profileNotice && <Alert tone="success">{profileNotice}</Alert>}
          {profileError && <Alert tone="error">{profileError}</Alert>}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-display-name" className={labelClass}>
                Nombre visible
              </label>
              <input
                id="profile-display-name"
                type="text"
                autoComplete="name"
                placeholder="Tu nombre"
                maxLength={60}
                className={`${inputClass} mt-1`}
                aria-invalid={profileForm.formState.errors.display_name ? 'true' : 'false'}
                {...profileForm.register('display_name')}
              />
              {profileForm.formState.errors.display_name && (
                <p className={errorClass}>
                  {profileForm.formState.errors.display_name.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="profile-occupation" className={labelClass}>
                Oficio
              </label>
              <Controller
                control={profileForm.control}
                name="occupation"
                render={({ field, fieldState }) => (
                  <>
                    <SelectMenu
                      id="profile-occupation"
                      className="mt-1"
                      value={field.value}
                      options={occupationOptions}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      disabled={occupationsQuery.isLoading}
                      invalid={Boolean(fieldState.error)}
                      describedBy={
                        fieldState.error ? 'profile-occupation-error' : undefined
                      }
                    />
                    {fieldState.error && (
                      <p id="profile-occupation-error" className={errorClass}>
                        {fieldState.error.message}
                      </p>
                    )}
                  </>
                )}
              />
            </div>
          </div>

          {occupation === 'Otro' && (
            <div>
              <label htmlFor="profile-occupation-custom" className={labelClass}>
                Detalle del oficio
              </label>
              <input
                id="profile-occupation-custom"
                type="text"
                maxLength={60}
                placeholder="Por ejemplo: diseñadora gráfica"
                className={`${inputClass} mt-1`}
                aria-invalid={
                  profileForm.formState.errors.occupation_custom ? 'true' : 'false'
                }
                {...profileForm.register('occupation_custom')}
              />
              {profileForm.formState.errors.occupation_custom && (
                <p className={errorClass}>
                  {profileForm.formState.errors.occupation_custom.message}
                </p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="profile-bio" className={labelClass}>
              Descripción
            </label>
            <textarea
              id="profile-bio"
              rows={3}
              maxLength={300}
              placeholder="Cuéntanos brevemente a qué te dedicas (opcional)."
              className={`${inputClass} mt-1 resize-y`}
              aria-invalid={profileForm.formState.errors.bio ? 'true' : 'false'}
              {...profileForm.register('bio')}
            />
            <div className="mt-1 flex items-start justify-between gap-3">
              <div>
                {profileForm.formState.errors.bio && (
                  <p className={errorClass + ' mt-0'}>
                    {profileForm.formState.errors.bio.message}
                  </p>
                )}
              </div>
              <span className="shrink-0 text-xs text-slate-500">{bioLength}/300</span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="profile-currency" className={labelClass}>
                Moneda
              </label>
              <Controller
                control={profileForm.control}
                name="currency_code"
                render={({ field, fieldState }) => (
                  <>
                    <SelectMenu
                      id="profile-currency"
                      className="mt-1"
                      value={field.value}
                      options={currencyOptions}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      disabled={currenciesQuery.isLoading}
                      invalid={Boolean(fieldState.error)}
                      describedBy={
                        fieldState.error ? 'profile-currency-error' : undefined
                      }
                    />
                    {currenciesQuery.isError && (
                      <p className={errorClass}>No se pudieron cargar las monedas.</p>
                    )}
                    {fieldState.error && (
                      <p id="profile-currency-error" className={errorClass}>
                        {fieldState.error.message}
                      </p>
                    )}
                  </>
                )}
              />
            </div>

            <div>
              <label htmlFor="profile-timezone" className={labelClass}>
                Zona horaria
              </label>
              <Controller
                control={profileForm.control}
                name="timezone"
                render={({ field, fieldState }) => (
                  <>
                    <SelectMenu
                      id="profile-timezone"
                      className="mt-1"
                      value={field.value}
                      options={timezoneOptions}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      invalid={Boolean(fieldState.error)}
                      describedBy={
                        fieldState.error ? 'profile-timezone-error' : undefined
                      }
                    />
                    {fieldState.error && (
                      <p id="profile-timezone-error" className={errorClass}>
                        {fieldState.error.message}
                      </p>
                    )}
                  </>
                )}
              />
            </div>

            <div>
              <label htmlFor="profile-locale" className={labelClass}>
                Idioma
              </label>
              <Controller
                control={profileForm.control}
                name="locale"
                render={({ field, fieldState }) => (
                  <>
                    <SelectMenu
                      id="profile-locale"
                      className="mt-1"
                      value={field.value}
                      options={LOCALE_OPTIONS}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      invalid={Boolean(fieldState.error)}
                      describedBy={
                        fieldState.error ? 'profile-locale-error' : undefined
                      }
                    />
                    {fieldState.error && (
                      <p id="profile-locale-error" className={errorClass}>
                        {fieldState.error.message}
                      </p>
                    )}
                  </>
                )}
              />
            </div>
          </div>

          <p className="text-xs text-slate-500">
            La zona horaria define qué día es «hoy» para tus ingresos. Cambiar de moneda no
            convierte ni modifica los ingresos ya registrados.
          </p>

          <div className="flex justify-end">
            <button
              type="submit"
              className={primaryButtonClass}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Cambiar contraseña</h2>
        <p className="mt-1 text-sm text-slate-600">
          Debe tener entre 8 y 128 caracteres, con mayúscula, minúscula y número. Deberás
          ingresar tu contraseña actual.
        </p>

        <form className="mt-5 max-w-md space-y-4" onSubmit={onChangePassword} noValidate>
          {passwordNotice && <Alert tone="success">{passwordNotice}</Alert>}
          {passwordError && <Alert tone="error">{passwordError}</Alert>}

          <div>
            <label htmlFor="password-current" className={labelClass}>
              Contraseña actual
            </label>
            <PasswordInput
              id="password-current"
              autoComplete="current-password"
              placeholder="Tu contraseña actual"
              className="mt-1"
              aria-invalid={
                passwordForm.formState.errors.current_password ? 'true' : 'false'
              }
              {...passwordForm.register('current_password')}
            />
            {passwordForm.formState.errors.current_password && (
              <p className={errorClass}>
                {passwordForm.formState.errors.current_password.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="password-new" className={labelClass}>
              Nueva contraseña
            </label>
            <PasswordInput
              id="password-new"
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              className="mt-1"
              aria-describedby="profile-password-requirements"
              aria-invalid={passwordForm.formState.errors.new_password ? 'true' : 'false'}
              {...passwordForm.register('new_password')}
            />
            <PasswordRequirements
              id="profile-password-requirements"
              requirements={passwordRequirements}
            />
            {passwordForm.formState.errors.new_password && (
              <p className={errorClass}>
                {passwordForm.formState.errors.new_password.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="password-confirm" className={labelClass}>
              Repite la nueva contraseña
            </label>
            <PasswordInput
              id="password-confirm"
              autoComplete="new-password"
              placeholder="Repite la nueva contraseña"
              className="mt-1"
              aria-describedby="profile-password-requirements"
              aria-invalid={
                passwordForm.formState.errors.confirm_password ? 'true' : 'false'
              }
              {...passwordForm.register('confirm_password')}
            />
            {passwordForm.formState.errors.confirm_password && (
              <p className={errorClass}>
                {passwordForm.formState.errors.confirm_password.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            className={secondaryButtonClass}
            disabled={passwordMutation.isPending}
          >
            {passwordMutation.isPending ? 'Actualizando…' : 'Cambiar contraseña'}
          </button>
        </form>
      </section>
    </div>
  )
}
