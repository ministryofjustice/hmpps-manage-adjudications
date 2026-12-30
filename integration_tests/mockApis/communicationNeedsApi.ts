import { SuperAgentRequest } from 'superagent'
import { stubFor } from './wiremock'

const stubPing = (status = 200): SuperAgentRequest =>
  stubFor({
    request: { method: 'GET', urlPattern: '/communicationNeeds/health/ping' },
    response: {
      status,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: { status: 'UP' },
    },
  })

const language = (description: string) => ({ id: `LANG_${description}`, code: description, description })

const stubGetCommunicationNeeds = ({
  prisonerNumber,
  preferredSpokenLanguage,
  secondaryLanguages = [],
}: {
  prisonerNumber: string
  preferredSpokenLanguage?: string
  secondaryLanguages?: string[]
}): SuperAgentRequest =>
  stubFor({
    request: { method: 'GET', url: `/communicationNeeds/v1/prisoner/${prisonerNumber}/communication-needs` },
    response: {
      status: 200,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: {
        prisonerNumber,
        languagePreferences: {
          preferredSpokenLanguage: preferredSpokenLanguage ? language(preferredSpokenLanguage) : null,
        },
        secondaryLanguages: secondaryLanguages.map(description => ({
          language: language(description),
          canRead: true,
          canWrite: true,
          canSpeak: true,
        })),
      },
    },
  })

export default { stubPing, stubGetCommunicationNeeds }
