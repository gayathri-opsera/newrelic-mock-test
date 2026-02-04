const { buildSchema } = require('graphql');

const schema = buildSchema(`
  type Query {
    actor: Actor
  }

  type Mutation {
    alertsNrqlConditionStaticCreate(
      accountId: Int!
      policyId: Int!
      condition: NrqlConditionInput!
    ): NrqlConditionResponse

    alertsNrqlConditionStaticUpdate(
      accountId: Int!
      id: Int!
      condition: NrqlConditionInput!
    ): NrqlConditionResponse

    dashboardCreate(
      accountId: Int!
      dashboard: DashboardInput!
    ): DashboardCreateResponse

    dashboardUpdate(
      guid: String!
      dashboard: DashboardInput!
    ): DashboardUpdateResponse
  }

  type Actor {
    account(id: Int!): Account
    accounts: [AccountInfo]
    entities(query: String): [Entity]
    entity(guid: String!): Entity
    user: User
  }

  type Account {
    id: Int
    name: String
    nrql(query: String!): NrqlResult
  }

  type AccountInfo {
    id: Int
    name: String
  }

  type NrqlResult {
    results: [NrqlResultItem]
    metadata: NrqlMetadata
  }

  scalar NrqlResultItem

  type NrqlMetadata {
    eventTypes: [String]
    eventType: String
    openEnded: Boolean
    beginTime: String
    endTime: String
    beginTimeMillis: Float
    endTimeMillis: Float
    facet: String
  }

  type Entity {
    guid: String
    name: String
    type: String
    domain: String
    entityType: String
    accountId: Int
    reporting: Boolean
    tags: [Tag]
    alertSeverity: String
    account: AccountInfo
  }

  type Tag {
    key: String
    values: [String]
  }

  type User {
    email: String
    id: Int
    name: String
  }

  input NrqlConditionInput {
    name: String!
    enabled: Boolean
    nrql: NrqlQueryInput!
    signal: SignalInput
    terms: [TermInput!]!
    description: String
    runbookUrl: String
    violationTimeLimitSeconds: Int
  }

  input NrqlQueryInput {
    query: String!
  }

  input SignalInput {
    aggregationWindow: Int
    aggregationMethod: String
    aggregationDelay: Int
    fillOption: String
    fillValue: Float
  }

  input TermInput {
    threshold: Float!
    thresholdOccurrences: String!
    thresholdDuration: Int!
    operator: String!
    priority: String!
  }

  type NrqlConditionResponse {
    id: Int
    name: String
    enabled: Boolean
    policyId: Int
    nrql: NrqlQuery
    signal: Signal
    terms: [Term]
    errors: [Error]
  }

  type NrqlQuery {
    query: String
  }

  type Signal {
    aggregationWindow: Int
    aggregationMethod: String
    aggregationDelay: Int
  }

  type Term {
    threshold: Float
    thresholdOccurrences: String
    thresholdDuration: Int
    operator: String
    priority: String
  }

  input DashboardInput {
    name: String!
    description: String
    permissions: String
    pages: [DashboardPageInput]
  }

  input DashboardPageInput {
    name: String!
    description: String
    widgets: [DashboardWidgetInput]
  }

  input DashboardWidgetInput {
    title: String!
    configuration: WidgetConfigurationInput
    layout: WidgetLayoutInput
  }

  input WidgetConfigurationInput {
    nrqlQueries: [NrqlQueryConfigInput]
  }

  input NrqlQueryConfigInput {
    accountId: Int!
    query: String!
  }

  input WidgetLayoutInput {
    column: Int
    row: Int
    width: Int
    height: Int
  }

  type DashboardCreateResponse {
    entityResult: Dashboard
    errors: [Error]
  }

  type DashboardUpdateResponse {
    entityResult: Dashboard
    errors: [Error]
  }

  type Dashboard {
    guid: String
    name: String
    description: String
    accountId: Int
    createdAt: String
    updatedAt: String
    permissions: String
    pages: [DashboardPage]
  }

  type DashboardPage {
    guid: String
    name: String
    description: String
    widgets: [DashboardWidget]
  }

  type DashboardWidget {
    id: String
    title: String
    layout: WidgetLayout
    visualization: Visualization
  }

  type WidgetLayout {
    column: Int
    row: Int
    width: Int
    height: Int
  }

  type Visualization {
    id: String
  }

  type Error {
    type: String
    description: String
  }
`);

module.exports = schema;
