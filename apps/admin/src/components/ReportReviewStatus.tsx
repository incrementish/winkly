'use client'

import { RadioGroupField } from '@payloadcms/ui'
import type { SelectFieldClientComponent } from 'payload'

export const ReportReviewStatus: SelectFieldClientComponent = (props) => (
  <RadioGroupField
    {...props}
    field={{ ...props.field, admin: { ...props.field.admin, layout: 'vertical' } }}
  />
)
