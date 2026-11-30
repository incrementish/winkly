'use client'

import { SelectInput, useField } from '@payloadcms/ui'
import type { TextFieldClientComponent } from 'payload'
import { genderOptions } from '../collections/genderOptions'

export const AdminGender: TextFieldClientComponent = ({ field, path, readOnly }) => {
  const { value, setValue, showError, disabled } = useField<string | null>({ path })

  return (
    <SelectInput
      name={field.name}
      path={path}
      label={field.label}
      options={genderOptions}
      value={value ?? undefined}
      readOnly={readOnly || disabled}
      showError={showError}
      onChange={(option) => {
        if (!option) setValue(null)
        else if (!Array.isArray(option) && typeof option.value === 'string') setValue(option.value)
      }}
    />
  )
}
