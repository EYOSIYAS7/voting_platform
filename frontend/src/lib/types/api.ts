/**
 * Domain Type Definitions for INSA E-Voting Platform
 * Synchronized with NestJS backend modules and TypeORM entities
 */

export enum SystemRole {
  SYSTEM_ADMIN = "SYSTEM_ADMIN",
  ELECTION_ADMIN = "ELECTION_ADMIN",
  EMPLOYEE = "EMPLOYEE",
  AUDITOR = "AUDITOR",
}

export enum EmployeeStatus {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
  PENDING = "PENDING",
  TERMINATED = "TERMINATED",
}

export enum UnitType {
  ORGANIZATION = "ORGANIZATION",
  DEPUTY_DIRECTORATE = "DEPUTY_DIRECTORATE",
  DIRECTORATE = "DIRECTORATE",
  DIVISION = "DIVISION",
  DEPARTMENT = "DEPARTMENT",
  TEAM = "TEAM",
  BRANCH = "BRANCH",
  OTHER = "OTHER",
}

export enum ElectionType {
  GENERAL = "GENERAL",
  UNIT_SCOPED = "UNIT_SCOPED",
  POSITION_SCOPED = "POSITION_SCOPED",
}

export enum ElectionStatus {
  DRAFT = "DRAFT",
  REGISTRATION = "REGISTRATION",
  UPCOMING = "UPCOMING",
  ACTIVE = "ACTIVE",
  ENDED = "ENDED",
  CANCELLED = "CANCELLED",
}

export enum CandidateStatus {
  PENDING = "PENDING",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
  WITHDRAWN = "WITHDRAWN",
}


// ── Auth & Account Types ───────────────────────────────────────────────────────

export interface LoginRequest {
  email: string;
  password: string;
}

export interface TokenResponse {
  accessToken: string;
  expiresIn: string;
  mustChangePassword: boolean;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface UserAccount {
  id: string;
  employeeId: string;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  lockedUntil: string | null;
}

export interface UserRoleScope {
  id?: string;
  role: SystemRole;
  orgUnitId: string | null;
  roleId?: string;
  userId?: string;
}

export interface AuthenticatedUser {
  userId: string;
  employeeId: string;
  email: string;
  roles: SystemRole[];
  scopes: Array<{ roleId: string; orgUnitId: string | null }>;
  mustChangePassword: boolean;
}

export interface UserProfileResponse {
  account: {
    id: string;
    mustChangePassword: boolean;
    lastLoginAt: string | null;
    isActive: boolean;
  };
  employee: EmployeeWithDetails;
  roles: UserRoleScope[];
}


// ── Organizational Entities ───────────────────────────────────────────────────

export interface Organization {
  id: string;
  name: string;
  description?: string | null;
  logoUrl?: string | null;
  status?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrganizationDto {
  name: string;
  description?: string;
  logoUrl?: string;
}

export interface UpdateOrganizationDto {
  name?: string;
  description?: string;
  logoUrl?: string;
  status?: string;
}

export interface OrganizationalUnit {
  id: string;
  organizationId: string;
  name: string;
  description?: string | null;
  unitType: UnitType;
  parentId?: string | null;
  parent?: OrganizationalUnit | null;
  children?: OrganizationalUnit[];
  headEmployeeId?: string | null;
  status?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrganizationalUnitDto {
  organizationId: string;
  parentId?: string;
  name: string;
  description?: string;
  unitType: UnitType;
  headEmployeeId?: string;
}

export interface UpdateOrganizationalUnitDto {
  name?: string;
  description?: string;
  unitType?: UnitType;
  parentId?: string;
  headEmployeeId?: string;
  status?: string;
}

export interface Position {
  id: string;
  name: string;
  level: number;
  description?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePositionDto {
  name: string;
  description?: string;
  level?: number;
}

export interface UpdatePositionDto {
  name?: string;
  description?: string;
  level?: number;
  isActive?: boolean;
}

export interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  organizationalUnitId: string;
  positionId?: string | null;
  status: EmployeeStatus;
  profileImageUrl?: string | null;
  hiredAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEmployeeDto {
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  organizationalUnitId: string;
  positionId?: string | null;
  status?: EmployeeStatus;
  hiredAt?: string;
  profileImageUrl?: string;
}

export interface UpdateEmployeeDto {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  organizationalUnitId?: string;
  positionId?: string | null;
  status?: EmployeeStatus;
  hiredAt?: string;
  profileImageUrl?: string;
}

export interface CreateAccountDto {
  employeeId: string;
  temporaryPassword: string;
}

export interface AssignRoleDto {
  userId: string;
  roleId: string;
  orgUnitId?: string;
}

export interface RoleEntity {
  id: string;
  name: SystemRole;
  description?: string;
  isSystemRole?: boolean;
}

export interface EmployeeWithDetails extends Employee {
  organizationalUnit?: OrganizationalUnit;
  position?: Position;
}

// ── Election Entities ─────────────────────────────────────────────────────────

export interface Election {
  id: string;
  organizationId: string;
  organization?: Organization;
  title: string;
  description: string | null;
  electionType: ElectionType;
  status: ElectionStatus;
  unitScopeId: string | null;
  registrationDeadline: string | null;
  startDate: string;
  endDate: string;
  onChainElectionId: string | null;
  maxCandidates: number;
  votersComputed: boolean;
  createdByEmployeeId: string | null;
  createdAt: string;
  updatedAt: string;
  rules?: EligibilityRule[];
}

export interface CreateElectionDto {
  title: string;
  description?: string;
  electionType?: ElectionType;
  organizationId: string;
  unitScopeId?: string;
  startDate: string;
  endDate: string;
  registrationDeadline?: string;
  maxCandidates?: number;
}

export interface UpdateElectionDto {
  title?: string;
  description?: string;
  electionType?: ElectionType;
  unitScopeId?: string;
  startDate?: string;
  endDate?: string;
  registrationDeadline?: string;
  maxCandidates?: number;
}

export interface PatchElectionStatusDto {
  status: ElectionStatus;
}

// ── Eligibility Engine ────────────────────────────────────────────────────────

export interface EligibilityRule {
  id: string;
  electionId: string;
  unitId: string | null;
  employeeId?: string | null;
  includeDescendants: boolean;
  allowedPositionIds: string[] | null;
  minTenureMonths: number;
  requiredStatus: string;
  description: string | null;
  createdAt: string;
}

export interface CreateEligibilityRuleDto {
  unitId?: string;
  employeeId?: string;
  includeDescendants?: boolean;
  allowedPositionIds?: string[];
  minTenureMonths?: number;
  requiredStatus?: string;
  description?: string;
}

export interface ElectionVoter {
  id: string;
  electionId: string;
  employeeId: string;
  employee?: EmployeeWithDetails;
  isEligible: boolean;
  txHash: string | null;
  hasVoted: boolean;
  votedAt: string | null;
  checkedAt: string;
}

export interface EligibilityCheckResponse {
  electionId: string;
  employeeId: string;
  isEligible: boolean;
  /** Field name the backend actually returns (GET /elections/:id/my-eligibility) */
  eligible?: boolean;
  hasVoted: boolean;
  votedAt: string | null;
  reason?: string;
}

// ── Candidate Management ──────────────────────────────────────────────────────

export interface Candidate {
  id: string;
  electionId: string;
  employeeId: string;
  employee?: EmployeeWithDetails;
  statement: string | null;
  slogan: string | null;
  photoUrl: string | null;
  status: CandidateStatus;
  rejectionReason: string | null;
  onChainCandidateIndex: number | null;
  nominatedByEmployeeId: string | null;
  reviewedByEmployeeId: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SelfNominateDto {
  statement?: string;
  slogan?: string;
  photoUrl?: string;
}

export interface NominateCandidateDto extends SelfNominateDto {
  employeeId: string;
}

export interface UpdateCandidateDto {
  statement?: string;
  slogan?: string;
  photoUrl?: string;
}

export interface ReviewCandidateDto {
  status: CandidateStatus.APPROVED | CandidateStatus.REJECTED;
  rejectionReason?: string;
}

// ── Voting & Live On-Chain Results ────────────────────────────────────────────

export interface PublishElectionDto {
  imageUrl?: string;
}

export interface CastVoteDto {
  candidateId: string;
  note?: string;
}

export interface CastVoteResponse {
  txHash: string;
  blockNumber: number;
  timestamp: string;
  electionId: string;
  onChainElectionId: string;
  message: string;
}

export interface CandidateResult {
  onChainCandidateIndex: number;
  candidateId: string | null;
  name: string;
  voteCount: number;
  percentage: string;
  statement: string | null;
  photoUrl: string | null;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
}

export interface VotingResultsResponse {
  electionId: string;
  onChainElectionId: string | null;
  title: string;
  status: ElectionStatus;
  totalVotes: number;
  candidates: CandidateResult[];
}

export interface VoteProofResponse {
  voted: boolean;
  txHash: string | null;
  votedAt: string | null;
  candidateId: null; // intentionally null to preserve ballot secrecy
}

// ── Decision Voting (Proposals) ────────────────────────────────────────────────
// A proposal is an Election with kind = PROPOSAL: a vote on a *thing*
// (project, procurement, budget, policy) instead of on people.

export enum ElectionKind {
  ELECTION = "ELECTION",
  PROPOSAL = "PROPOSAL",
}

export enum ProposalCategory {
  PROJECT = "PROJECT",
  PROCUREMENT = "PROCUREMENT",
  BUDGET = "BUDGET",
  POLICY = "POLICY",
  OTHER = "OTHER",
}

export enum BallotFormat {
  YES_NO_ABSTAIN = "YES_NO_ABSTAIN",
  SINGLE_CHOICE = "SINGLE_CHOICE",
  MULTI_SELECT = "MULTI_SELECT",
}

export enum ProposalOutcome {
  PASSED = "PASSED",
  REJECTED = "REJECTED",
  NO_QUORUM = "NO_QUORUM",
  TIE = "TIE",
}

export interface ProposalAttachment {
  name: string;
  url: string;
  /** Hex SHA-256 of the file contents */
  sha256: string;
}

export interface ProposalOption {
  id: string;
  electionId: string;
  label: string;
  description: string | null;
  position: number;
  systemKey: "YES" | "NO" | "ABSTAIN" | null;
  onChainSlotId: number | null;
}

export interface ProposalOutcomeDetails {
  turnout: number;
  eligibleCount: number;
  turnoutPercent: number;
  quorumMet: boolean;
  winningOptionIds: string[];
  tiedOptionIds: string[];
  reason: string;
  turnoutSource?: "chain" | "database";
}

export interface Proposal extends Election {
  kind: ElectionKind;
  proposalCategory: ProposalCategory | null;
  ballotFormat: BallotFormat | null;
  maxSelections: number | null;
  body: string | null;
  attachments: ProposalAttachment[] | null;
  quorumPercent: number | null;
  thresholdPercent: number | null;
  documentHash: string | null;
  eligibleCountAtPublish: number | null;
  onChainPublishBlock: string | null;
  outcome: ProposalOutcome | null;
  outcomeDetails: ProposalOutcomeDetails | null;
  outcomeComputedAt: string | null;
}

export interface ProposalWithDetails extends Proposal {
  options: ProposalOption[];
  eligibilityRules: EligibilityRule[];
}

export interface ProposalOptionInput {
  label: string;
  description?: string;
}

export interface CreateProposalDto {
  title: string;
  description?: string;
  body: string;
  organizationId: string;
  category: ProposalCategory;
  ballotFormat: BallotFormat;
  maxSelections?: number;
  options?: ProposalOptionInput[];
  attachments?: ProposalAttachment[];
  quorumPercent: number;
  thresholdPercent: number;
  startDate: string;
  endDate: string;
  eligibilityRules?: CreateEligibilityRuleDto[];
}

export interface CastProposalVoteResponse {
  txHashes: string[];
  votedAt: string;
  complete: boolean;
}

export interface ProposalOptionResult {
  optionId: string;
  label: string;
  description: string | null;
  systemKey: ProposalOption["systemKey"];
  onChainSlotId: number | null;
  votes: number;
  percentOfVoters: number;
}

export interface ProposalResultsResponse {
  proposalId: string;
  onChainElectionId: string;
  title: string;
  status: ElectionStatus;
  ballotFormat: BallotFormat;
  quorumPercent: number;
  thresholdPercent: number;
  maxSelections: number | null;
  turnout: number;
  turnoutSource: "chain" | "database";
  eligibleCount: number;
  totalSelections: number;
  options: ProposalOptionResult[];
  outcome: ProposalOutcomeDetails & { outcome: ProposalOutcome; final: boolean };
}

export interface ProposalVerification {
  published: boolean;
  onChainElectionId?: string;
  onChainPublishBlock?: string | null;
  onChainManifest?: {
    v: number; kind: "PROPOSAL"; fmt: string; max: number; q: number; t: number; elig: number; doc: string;
  } | null;
  onChainDescriptionRaw?: string;
  documentHash: {
    computed: string;
    onChain: string | null;
    recordedAtPublish?: string | null;
    matches: boolean | null;
  };
  rulesMatchDatabase?: boolean;
  options?: { optionId: string; label: string; onChainSlotId: number | null; onChainName: string | null; matches: boolean }[];
  allOptionsMatch?: boolean;
  turnout?: { chain: number | null; database: number; matches: boolean | null };
  myBallot?: { voted: boolean; txHashes: string[]; votedAt: string | null };
}
