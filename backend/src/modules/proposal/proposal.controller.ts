import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';

import { ProposalService } from './proposal.service.js';
import { CastProposalVoteDto, CreateProposalDto, UpdateProposalDto } from './dto/proposal.dto.js';
import { PatchElectionStatusDto } from '../election/dto/election.dto.js';
import { ElectionStatus } from '../election/entities/election.entity.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';

/**
 * Decision votes (project, procurement, budget, policy).
 * Eligibility rules and voter roll endpoints are shared with elections:
 * /elections/:id/eligibility-rules, /elections/:id/compute-voters,
 * /elections/:id/voters, /elections/:id/my-eligibility.
 */
@ApiTags('proposals')
@ApiBearerAuth()
@Controller('proposals')
@UseGuards(PermissionsGuard)
export class ProposalController {
  constructor(private readonly service: ProposalService) {}

  @Post()
  @RequirePermissions('create:proposal')
  @ApiOperation({ summary: 'Create a decision proposal (DRAFT)' })
  create(@Body() dto: CreateProposalDto, @CurrentUser('employeeId') employeeId: string) {
    return this.service.create(dto, employeeId);
  }

  @Get()
  @ApiOperation({ summary: 'List proposals' })
  @ApiQuery({ name: 'organizationId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ElectionStatus })
  findAll(
    @Query('organizationId') organizationId?: string,
    @Query('status') status?: ElectionStatus,
  ) {
    return this.service.findAll(organizationId, status);
  }

  @Get('mine')
  @ApiOperation({ summary: 'Proposals the authenticated employee is eligible to vote on' })
  findMine(@CurrentUser('employeeId') employeeId: string) {
    return this.service.findMine(employeeId);
  }

  @Get('created-by-me')
  @ApiOperation({ summary: 'Proposals created by the authenticated employee' })
  findCreatedByMe(@CurrentUser('employeeId') employeeId: string) {
    return this.service.findCreatedByMe(employeeId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a proposal with its options and eligibility rules' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @Put(':id')
  @RequirePermissions('update:proposal')
  @ApiOperation({ summary: 'Edit a DRAFT proposal (content freezes once published)' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProposalDto) {
    return this.service.update(id, dto);
  }

  @Patch(':id/status')
  @RequirePermissions('update:proposal')
  @ApiOperation({ summary: 'Advance or cancel a proposal (ACTIVE publishes it on-chain)' })
  patchStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PatchElectionStatusDto) {
    return this.service.patchStatus(id, dto);
  }

  @Post(':id/vote')
  @RequirePermissions('create:vote')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cast a ballot (relayed on-chain; selections are never stored off-chain)' })
  vote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CastProposalVoteDto,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.service.castVote(id, dto, employeeId);
  }

  @Get(':id/results')
  @RequirePermissions('read:result')
  @ApiOperation({ summary: 'Live on-chain tally and (provisional or final) outcome' })
  results(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getResults(id);
  }

  @Get(':id/verify')
  @ApiOperation({ summary: 'Verify document hash, options and turnout against the chain' })
  verify(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('employeeId') employeeId: string) {
    return this.service.verify(id, employeeId);
  }
}
