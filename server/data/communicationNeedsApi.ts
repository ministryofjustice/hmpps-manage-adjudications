import { asSystem, RestClient } from '@ministryofjustice/hmpps-rest-client'

import logger from '../../logger'
import config from '../config'

interface ReferenceDataValue {
  code: string
  description: string
}

interface CommunicationNeeds {
  languagePreferences?: { preferredSpokenLanguage?: ReferenceDataValue | null } | null
  secondaryLanguages?: { language?: ReferenceDataValue | null }[]
}

export interface Languages {
  /** Not present if none is recorded */
  preferredSpokenLanguage?: string
  secondaryLanguages: string[]
}

/** Core Person Record's Communication Needs API */
export class CommunicationNeedsApi extends RestClient {
  constructor(systemToken: string) {
    super('Communication Needs API', config.apis.communicationNeeds, logger, {
      getToken: async () => systemToken,
    })
  }

  /** The prisoner's preferred spoken language and other languages, by description */
  async getLanguages(prisonerNumber: string): Promise<Languages> {
    const { languagePreferences, secondaryLanguages } = await this.get<CommunicationNeeds>(
      { path: `/v1/prisoner/${encodeURIComponent(prisonerNumber)}/communication-needs` },
      asSystem(),
    )
    return {
      preferredSpokenLanguage: languagePreferences?.preferredSpokenLanguage?.description,
      secondaryLanguages: (secondaryLanguages ?? []).map(({ language }) => language?.description).filter(Boolean),
    }
  }
}
