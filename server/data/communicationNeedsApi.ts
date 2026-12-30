import { asSystem, RestClient } from '@ministryofjustice/hmpps-rest-client'

import logger from '../../logger'
import config from '../config'

interface ReferenceDataValue {
  code: string
  description: string
}

interface CommunicationNeeds {
  languagePreferences?: { preferredSpokenLanguage?: ReferenceDataValue | null } | null
  secondaryLanguages?: ({ language?: ReferenceDataValue | null } | null)[] | null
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

  /** The prisoner's preferred spoken language and other languages, by description. None if there is no record */
  async getLanguages(prisonerNumber: string): Promise<Languages> {
    let communicationNeeds: CommunicationNeeds
    try {
      communicationNeeds = await this.get<CommunicationNeeds>(
        { path: `/v1/prisoner/${encodeURIComponent(prisonerNumber)}/communication-needs` },
        asSystem(),
      )
    } catch (error) {
      if (error.responseStatus !== 404) throw error
      return { secondaryLanguages: [] }
    }
    const { languagePreferences, secondaryLanguages } = communicationNeeds
    return {
      preferredSpokenLanguage: languagePreferences?.preferredSpokenLanguage?.description,
      secondaryLanguages: (secondaryLanguages ?? []).map(entry => entry?.language?.description).filter(Boolean),
    }
  }
}
