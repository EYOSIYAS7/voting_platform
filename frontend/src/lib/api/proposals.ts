import { api } from './client';
import {
  ElectionStatus,
  Proposal,
  ProposalWithDetails,
  CreateProposalDto,
  CastProposalVoteResponse,
  ProposalResultsResponse,
  ProposalVerification,
  EligibilityCheckResponse,
} from '../types/api';

/**
 * Decision voting API. Eligibility rules and the voter roll are shared with
 * elections and stay under /elections/:id/… (see electionsApi).
 */
export const proposalsApi = {
  getProposals(params?: { organizationId?: string; status?: ElectionStatus }): Promise<Proposal[]> {
    return api.get<Proposal[]>('/proposals', { params });
  },

  /** Proposals the authenticated employee is eligible to vote on */
  getMyProposals(): Promise<Proposal[]> {
    return api.get<Proposal[]>('/proposals/mine');
  },

  getMyCreatedProposals(): Promise<Proposal[]> {
    return api.get<Proposal[]>('/proposals/created-by-me');
  },

  getProposal(id: string): Promise<ProposalWithDetails> {
    return api.get<ProposalWithDetails>(`/proposals/${id}`);
  },

  createProposal(dto: CreateProposalDto): Promise<ProposalWithDetails> {
    return api.post<ProposalWithDetails>('/proposals', dto);
  },

  updateProposal(id: string, dto: Partial<Omit<CreateProposalDto, 'organizationId' | 'eligibilityRules'>>): Promise<ProposalWithDetails> {
    return api.put<ProposalWithDetails>(`/proposals/${id}`, dto);
  },

  patchStatus(id: string, status: ElectionStatus): Promise<ProposalWithDetails> {
    return api.patch<ProposalWithDetails>(`/proposals/${id}/status`, { status });
  },

  castVote(id: string, optionIds: string[]): Promise<CastProposalVoteResponse> {
    return api.post<CastProposalVoteResponse>(`/proposals/${id}/vote`, { optionIds });
  },

  getResults(id: string): Promise<ProposalResultsResponse> {
    return api.get<ProposalResultsResponse>(`/proposals/${id}/results`);
  },

  verify(id: string): Promise<ProposalVerification> {
    return api.get<ProposalVerification>(`/proposals/${id}/verify`);
  },

  checkMyEligibility(id: string): Promise<EligibilityCheckResponse> {
    return api.get<EligibilityCheckResponse>(`/elections/${id}/my-eligibility`);
  },
};
