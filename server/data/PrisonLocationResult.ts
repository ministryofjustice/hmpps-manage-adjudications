export type AgencyId = string

export type LocationUuid = string

/** Subset of Prison Register’s agency details used by this service */
export interface Agency {
  agencyId: string
  description: string | null
  agencyType: string
  active: boolean
}

/** A wing (top level of the residential hierarchy) that lists can be filtered by */
export type Location = {
  /** DPS location ID */
  locationUuid: string
  /** The start of the cell location of every prisoner on the wing, such as MDI-1 */
  locationPrefix: string
  userDescription: string
  agencyId: string
}

/** Locations inside Prison's summary of a top-level residential location */
export type ResidentialFirstLevelLocation = {
  locationId: string
  locationCode: string
  localName?: string
}

export type IncidentLocation = {
  locationUuid: string
  locationPrefix: string
  userDescription: string
  agencyId?: string
}

export type LocationsApiLocation = {
  id: string
  prisonId?: string
  localName: string
  pathHierarchy?: string
  key: string
}
