import type { AuditClientConfig } from '@ministryofjustice/hmpps-audit-client'

const production = process.env.NODE_ENV === 'production'

function get<T>(name: string, fallback: T, options = { requireInProduction: false }): T | string {
  if (process.env[name]) {
    return process.env[name]
  }
  if (fallback !== undefined && (!production || !options.requireInProduction)) {
    return fallback
  }
  throw new Error(`Missing env var ${name}`)
}

const requiredInProduction = { requireInProduction: true }

export class AgentConfig {
  timeout: number

  constructor(timeout = 8000) {
    this.timeout = timeout
  }
}

export interface ApiConfig {
  url: string
  timeout: {
    response: number
    deadline: number
  }
  agent: AgentConfig
}

const auditConfig = (): AuditClientConfig => {
  const auditEnabled = get('AUDIT_ENABLED', 'false') === 'true'
  return {
    enabled: auditEnabled,
    queueUrl: get(
      'AUDIT_SQS_QUEUE_URL',
      'http://localhost:4566/000000000000/mainQueue',
      auditEnabled ? requiredInProduction : { requireInProduction: false },
    ),
    serviceName: get(
      'AUDIT_SERVICE_NAME',
      'UNASSIGNED',
      auditEnabled ? requiredInProduction : { requireInProduction: false },
    ),
    region: get('AUDIT_SQS_REGION', 'eu-west-2'),
  }
}

// Hides the location, prison and photo of high-profile prisoners outside the user's caseloads (IR-2247).
// Needs the Permissions API and ROLE_PERMISSIONS_API__HIGH_PROFILE_PRISONERS__RO on the system client.
const highProfilePrisonersEnabled = get('HIGH_PROFILE_PRISONERS_ENABLED', 'false') === 'true'

export default {
  productId: 'DPS001',
  buildNumber: get('BUILD_NUMBER', '1_0_0', requiredInProduction),
  gitRef: get('GIT_REF', 'xxxxxxxxxxxxxxxxxxx', requiredInProduction),
  branchName: get('GIT_BRANCH', 'xxxxxxxxxxxxxxxxxxx', requiredInProduction),
  production,
  https: production,
  staticResourceCacheDuration: '1h',
  redis: {
    enabled: get('REDIS_ENABLED', 'false', requiredInProduction) === 'true',
    host: get('REDIS_HOST', 'localhost', requiredInProduction),
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_AUTH_TOKEN,
    tls_enabled: get('REDIS_TLS_ENABLED', 'false'),
  },
  session: {
    secret: get('SESSION_SECRET', 'app-insecure-default-session', requiredInProduction),
    expiryMinutes: Number(get('WEB_SESSION_TIMEOUT_IN_MINUTES', 120)),
  },
  apis: {
    gotenberg: {
      url: get('GOTENBERG_API_URL', 'http://localhost:3001', requiredInProduction),
      healthPath: '/health',
      pdfMargins: {
        marginTop: '1.0',
        marginBottom: '0.8',
        marginLeft: '0.0',
        marginRight: '0.0',
        scale: '0.93',
      },
      adjudicationsUrl: get('ADJUDICATIONS_URL', 'http://host.docker.internal:3000', requiredInProduction),
    },
    hmppsAuth: {
      url: get('HMPPS_AUTH_URL', 'http://localhost:9090/auth', requiredInProduction),
      healthPath: '/health/ping',
      externalUrl: get('HMPPS_AUTH_EXTERNAL_URL', get('HMPPS_AUTH_URL', 'http://localhost:9090/auth')),
      timeout: {
        response: Number(get('HMPPS_AUTH_TIMEOUT_RESPONSE', 10000)),
        deadline: Number(get('HMPPS_AUTH_TIMEOUT_DEADLINE', 10000)),
      },
      agent: new AgentConfig(),
      apiClientId: get('API_CLIENT_ID', 'manage-adjudications', requiredInProduction),
      apiClientSecret: get('API_CLIENT_SECRET', 'clientsecret', requiredInProduction),
      systemClientId: get('SYSTEM_CLIENT_ID', 'manage-adjudications-client', requiredInProduction),
      systemClientSecret: get('SYSTEM_CLIENT_SECRET', 'clientsecret', requiredInProduction),
    },
    hmppsManageUsers: {
      url: get('HMPPS_MANAGE_USERS_API_URL', 'http://localhost:8080', requiredInProduction),
      healthPath: '/health/ping',
      timeout: {
        response: Number(get('MANAGE_USERS_API_TIMEOUT_RESPONSE', 10000)),
        deadline: Number(get('MANAGE_USERS_API_TIMEOUT_DEADLINE', 10000)),
      },
      agent: new AgentConfig(),
    },
    locationsInsidePrison: {
      url: get('LOCATIONS_INSIDE_PRISON_API_URL', 'http://localhost:8080', requiredInProduction),
      healthPath: '/health/ping',
      timeout: {
        response: Number(get('LOCATIONS_INSIDE_PRISON_API_TIMEOUT_RESPONSE', 10000)),
        deadline: Number(get('LOCATIONS_INSIDE_PRISON_API_TIMEOUT_DEADLINE', 10000)),
      },
      agent: new AgentConfig(),
    },
    alert: {
      url: get('ALERT_API_URL', 'http://localhost:8080', requiredInProduction),
      healthPath: '/health/ping',
      timeout: {
        response: Number(get('ALERT_API_TIMEOUT_RESPONSE', 10000)),
        deadline: Number(get('ALERT_API_TIMEOUT_DEADLINE', 10000)),
      },
      agent: new AgentConfig(),
    },
    prison: {
      url: get('PRISON_API_URL', 'http://localhost:8080', requiredInProduction),
      healthPath: '/health/ping',
      timeout: {
        response: Number(get('PRISON_API_TIMEOUT_RESPONSE', 10000)),
        deadline: Number(get('PRISON_API_TIMEOUT_DEADLINE', 10000)),
      },
      agent: new AgentConfig(),
    },
    prisonRegister: {
      url: get('PRISON_REGISTER_API_URL', 'http://localhost:8085', requiredInProduction),
      healthPath: '/health/ping',
      externalUrl: get('PRISON_REGISTER_API_EXTERNAL_URL', get('PRISON_REGISTER_API_URL', 'http://localhost:8085')),
      timeout: {
        response: Number(get('PRISON_REGISTER_API_TIMEOUT_RESPONSE', 10000)),
        deadline: Number(get('PRISON_REGISTER_API_TIMEOUT_DEADLINE', 10000)),
      },
      agent: new AgentConfig(),
    },
    personLocation: {
      url: get('PERSON_LOCATION_API_URL', 'http://localhost:8080', requiredInProduction),
      healthPath: '/health/ping',
      // Pages still work without this service, so they should not wait long for it
      timeout: {
        response: Number(get('PERSON_LOCATION_API_TIMEOUT_RESPONSE', 2000)),
        deadline: Number(get('PERSON_LOCATION_API_TIMEOUT_DEADLINE', 2000)),
      },
      agent: new AgentConfig(),
    },
    dataInsights: {
      url: get('DATA_INSIGHTS_API_URL', 'http://localhost:8080', requiredInProduction),
      healthPath: '/health/ping',
      timeout: {
        response: Number(get('DATA_INSIGHTS_API_TIMEOUT_RESPONSE', 10000)),
        deadline: Number(get('DATA_INSIGHTS_API_TIMEOUT_DEADLINE', 10000)),
      },
      agent: new AgentConfig(),
    },
    prisonerSearch: {
      url: get('PRISONER_SEARCH_API_URL', 'http://localhost:8083', requiredInProduction),
      healthPath: '/health/ping',
      timeout: {
        response: Number(get('PRISONER_SEARCH_TIMEOUT_RESPONSE', 10000)),
        deadline: Number(get('PRISONER_SEARCH_TIMEOUT_DEADLINE', 10000)),
      },
      agent: new AgentConfig(),
    },
    communicationNeeds: {
      url: get('PERSON_COMMUNICATION_NEEDS_API_URL', 'http://localhost:8080', requiredInProduction),
      healthPath: '/health/ping',
      timeout: {
        response: Number(get('PERSON_COMMUNICATION_NEEDS_API_TIMEOUT_RESPONSE', 10000)),
        deadline: Number(get('PERSON_COMMUNICATION_NEEDS_API_TIMEOUT_DEADLINE', 10000)),
      },
      agent: new AgentConfig(),
    },
    adjudications: {
      url: get('MANAGE_ADJUDICATIONS_API_URL', 'http://localhost:3003', requiredInProduction),
      healthPath: '/health/ping',
      timeout: {
        response: Number(get('MANAGE_ADJUDICATIONS_TIMEOUT_RESPONSE', 10000)),
        deadline: Number(get('MANAGE_ADJUDICATIONS_TIMEOUT_DEADLINE', 10000)),
      },
      agent: new AgentConfig(),
    },
    curious: {
      url: get('CURIOUS_API_URL', 'http://localhost:3004', requiredInProduction),
      healthPath: '/ping',
      timeout: {
        response: Number(get('CURIOUS_TIMEOUT_RESPONSE', 10000)),
        deadline: Number(get('CURIOUS_TIMEOUT_DEADLINE', 10000)),
      },
      agent: new AgentConfig(),
    },
    tokenVerification: {
      url: get('TOKEN_VERIFICATION_API_URL', 'http://localhost:8100', requiredInProduction),
      healthPath: '/health/ping',
      timeout: {
        response: Number(get('TOKEN_VERIFICATION_API_TIMEOUT_RESPONSE', 5000)),
        deadline: Number(get('TOKEN_VERIFICATION_API_TIMEOUT_DEADLINE', 5000)),
      },
      agent: new AgentConfig(),
      enabled: get('TOKEN_VERIFICATION_ENABLED', 'false') === 'true',
    },
    permissions: {
      url: get(
        'PERMISSIONS_API_URL',
        'http://localhost:8084',
        highProfilePrisonersEnabled ? requiredInProduction : { requireInProduction: false },
      ),
      healthPath: '/health/ping',
      timeout: {
        response: Number(get('PERMISSIONS_API_TIMEOUT_RESPONSE', 10000)),
        deadline: Number(get('PERMISSIONS_API_TIMEOUT_DEADLINE', 10000)),
      },
      agent: new AgentConfig(),
    },
    frontendComponents: {
      url: get('FRONTEND_COMPONENT_API_URL', 'http://localhost:8082', requiredInProduction),
      healthPath: '/health',
      timeout: {
        response: Number(get('FRONTEND_COMPONENT_API_TIMEOUT_RESPONSE', 50000)),
        deadline: Number(get('FRONTEND_COMPONENT_API_TIMEOUT_DEADLINE', 50000)),
      },
      agent: new AgentConfig(Number(get('FRONTEND_COMPONENT_API_TIMEOUT_RESPONSE', 5000))),
    },
  },
  sqs: {
    audit: auditConfig(),
  },
  analytics: {
    tagManagerContainerId: get('TAG_MANAGER_CONTAINER_ID', ''),
  },
  domain: get('INGRESS_URL', 'http://localhost:3000', requiredInProduction),
  digitalPrisonServiceUrl: get('DIGITAL_PRISON_SERVICE_URL', 'http://localhost:3002', requiredInProduction),
  prisonerProfileServiceUrl: get('PRISONER_PROFILE_SERVICE_URL', 'http://localhost:3005', requiredInProduction),
  supportUrl: get('SUPPORT_URL', 'http://localhost:3003', requiredInProduction),
  maintenanceModeFlag: get('MAINTENANCE_MODE', false, requiredInProduction),
  environmentName: get('ENVIRONMENT_NAME', ''),
  offenceVersion: get('OFFENCE_VERSION', 1, requiredInProduction),
  features: {
    highProfilePrisonersEnabled,
  },
}
