import { getPrisonerLocationDescription } from './ConfirmedOnReportData'

describe('getPrisonerLocationDescription', () => {
  it.each([
    ['the prison and cell', 'Moorland (HMP & YOI)', '5-2-A-050', 'Moorland (HMP & YOI) - 5-2-A-050'],
    ['the prison when there is no cell', 'Moorland (HMP & YOI)', null, 'Moorland (HMP & YOI) - Unknown'],
    ['one word when the location is restricted', 'Restricted', 'Restricted', 'Restricted'],
  ])('gives %s', (_, prisonerAgencyName, prisonerLivingUnitName, expected) => {
    expect(getPrisonerLocationDescription({ prisonerAgencyName, prisonerLivingUnitName })).toEqual(expected)
  })
})
