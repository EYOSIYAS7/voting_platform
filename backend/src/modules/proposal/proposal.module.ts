import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Election } from '../election/entities/election.entity.js';
import { ElectionVoter } from '../election/entities/election-voter.entity.js';
import { ProposalOption } from './entities/proposal-option.entity.js';

import { ProposalService } from './proposal.service.js';
import { ProposalController } from './proposal.controller.js';

import { ElectionModule } from '../election/election.module.js';
import { VotingModule } from '../voting/voting.module.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Election, ElectionVoter, ProposalOption]),
    ElectionModule,
    VotingModule,
    AuthModule,
  ],
  providers: [ProposalService],
  controllers: [ProposalController],
  exports: [ProposalService],
})
export class ProposalModule {}
