import moment from 'moment'
import { FormError } from '../../../../@types/template'
import { exampleFutureDate, parseDatePickerDate } from '../../punishmentBatch/duration/durationValidation'

type PunishmentForm = {
  endDate: string
}

const errors: { [key: string]: FormError } = {
  MISSING_DATE: {
    href: '#endDate',
    text: `Enter when the punishment must be completed by, for example, ${exampleFutureDate('', 30)}`,
  },
  INVALID_DATE: {
    href: '#endDate',
    text: `Select an available date from the calendar`,
  },
}

export default function validateForm({ endDate }: PunishmentForm): FormError | null {
  const date = parseDatePickerDate(endDate)

  if (!date) {
    return errors.MISSING_DATE
  }
  if (date.isBefore(moment(), 'day')) {
    return errors.INVALID_DATE
  }

  return null
}
