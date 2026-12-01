export type FieldErrors = Record<string, string>

type ApiValidationPayload = {
  errors?: Record<string, string[] | string>
  response?: { data?: { errors?: Record<string, string[] | string> } }
}

export function extractFieldErrors(error: unknown): FieldErrors {
  const candidate = error as ApiValidationPayload | null
  const errors = candidate?.response?.data?.errors ?? candidate?.errors
  if (!errors || typeof errors !== 'object') return {}

  return Object.fromEntries(
    Object.entries(errors)
      .map(([field, messages]) => [
        field,
        Array.isArray(messages) ? String(messages[0] ?? '') : String(messages ?? ''),
      ] as const)
      .filter(([, message]) => message.length > 0),
  )
}

/**
 * Focuses and scrolls to the first field rejected by the API.
 * Custom select/button controls can participate with data-validation-field.
 */
export function focusFirstInvalidField(
  form: HTMLFormElement | null,
  errors: FieldErrors,
): void {
  if (!form) return

  const firstField = Object.keys(errors)[0]
  if (!firstField) return

  const target = Array.from(
    form.querySelectorAll<HTMLElement>('[data-validation-field], [data-validation-fields]'),
  ).find((element) => {
    const fields = [
      element.dataset.validationField,
      ...(element.dataset.validationFields ?? '').split(/\\s+/),
    ].filter(Boolean)
    return fields.includes(firstField)
  })
    ?? Array.from(form.querySelectorAll<HTMLElement>('[name]'))
      .find((element) => (element as HTMLInputElement).name === firstField)

  if (!target) return

  target.scrollIntoView({ behavior: 'smooth', block: 'center' })
  target.focus({ preventScroll: true })
}
