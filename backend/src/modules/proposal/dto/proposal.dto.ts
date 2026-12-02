import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsString,
  IsEnum,
  IsOptional,
  IsDateString,
  IsUUID,
  IsInt,
  Min,
  Max,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ArrayUnique,
  MaxLength,
  MinLength,
  ValidateNested,
  IsUrl,
  Matches,
} from 'class-validator';
import {
  BallotFormat,
  ProposalCategory,
} from '../../election/entities/election.entity.js';
import { CreateEligibilityRuleDto } from '../../election/dto/election.dto.js';

export class ProposalOptionInputDto {
  @ApiProperty({ example: 'Vendor A — Acme Corp' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  label: string;

  @ApiPropertyOptional({ example: 'Quote: $48,000. 3-year support included.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}

export class ProposalAttachmentDto {
  @ApiProperty({ example: 'vendor-comparison.pdf' })
  @IsString()
  @MaxLength(200)
  name: string;

  @ApiProperty({ example: 'https://intranet.example.com/files/vendor-comparison.pdf' })
  @IsUrl({ require_tld: false })
  @MaxLength(2000)
  url: string;

  @ApiProperty({ description: 'Hex SHA-256 of the file contents', example: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' })
  @Matches(/^[a-f0-9]{64}$/)
  sha256: string;
}

export class CreateProposalDto {
  @ApiProperty({ example: 'Select vendor for the 2026 laptop refresh' })
  @IsString()
  @MinLength(4)
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional({ description: 'Short summary shown on cards' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ description: 'Full proposal text (markdown). Anchored on-chain by hash.' })
  @IsString()
  @MinLength(1)
  @MaxLength(50000)
  body: string;

  @ApiProperty()
  @IsUUID()
  organizationId: string;

  @ApiProperty({ enum: ProposalCategory })
  @IsEnum(ProposalCategory)
  category: ProposalCategory;

  @ApiProperty({ enum: BallotFormat })
  @IsEnum(BallotFormat)
  ballotFormat: BallotFormat;

  @ApiPropertyOptional({ description: 'MULTI_SELECT only: max options a voter may pick' })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxSelections?: number;

  @ApiPropertyOptional({
    type: [ProposalOptionInputDto],
    description: 'Required for SINGLE_CHOICE / MULTI_SELECT (2–50). Ignored for YES_NO_ABSTAIN.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProposalOptionInputDto)
  options?: ProposalOptionInputDto[];

  @ApiPropertyOptional({ type: [ProposalAttachmentDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ProposalAttachmentDto)
  attachments?: ProposalAttachmentDto[];

  @ApiProperty({ example: 50, description: '% of eligible voters that must vote' })
  @IsInt()
  @Min(0)
  @Max(100)
  quorumPercent: number;

  @ApiProperty({ example: 50, description: '% needed to pass (50 = simple majority, 67 ≈ two-thirds)' })
  @IsInt()
  @Min(1)
  @Max(100)
  thresholdPercent: number;

  @ApiProperty({ example: '2026-12-01T08:00:00.000Z' })
  @IsDateString()
  startDate: string;

  @ApiProperty({ example: '2026-12-07T17:00:00.000Z' })
  @IsDateString()
  endDate: string;

  @ApiPropertyOptional({
    type: [CreateEligibilityRuleDto],
    description: 'OR-ed eligibility rules. Empty = all active employees of the organization.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateEligibilityRuleDto)
  eligibilityRules?: CreateEligibilityRuleDto[];
}

/** Rules are managed via /elections/:id/eligibility-rules after creation. */
export class UpdateProposalDto extends PartialType(
  OmitType(CreateProposalDto, ['organizationId', 'eligibilityRules'] as const),
) {}

export class CastProposalVoteDto {
  @ApiProperty({
    type: [String],
    description: 'Selected option IDs. Exactly 1 unless the format is MULTI_SELECT.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  optionIds: string[];
}
