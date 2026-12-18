export type PrisonLocation = {
  locationId: number
  locationUuid: string
  locationPrefix: string
  userDescription: string
}

export type AgencyId = string

export type LocationId = number

export type LocationUuid = string

/** Subset of Prison Register’s agency details used by this service */
export interface Agency {
  agencyId: string
  description: string | null
  agencyType: string
  active: boolean
}

export type Location = {
  locationId: number
  locationUuid: string
  locationPrefix: string
  userDescription: string
  agencyId: string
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
