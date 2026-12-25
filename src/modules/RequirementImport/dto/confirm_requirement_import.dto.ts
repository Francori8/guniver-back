import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import type { RequirementItemKind } from './preview_requirement_import.response.dto';

const ITEM_KINDS: RequirementItemKind[] = [
  'subject_approved',
  'module_credits',
  'module_complete',
  'unrecognized',
];

export class ConfirmRequirementItemDto {
  @IsIn(ITEM_KINDS)
  kind: RequirementItemKind;

  @IsBoolean()
  @IsOptional()
  excluded: boolean;

  @IsInt()
  @Min(1)
  @IsOptional()
  matchedCareerSubjectId?: number;

  @IsInt()
  @Min(1)
  @IsOptional()
  matchedModuleId?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  requiredCredits?: number;
}

export class ConfirmRequirementSectionDto {
  @IsIn(['cursar', 'aprobar'])
  kind: 'cursar' | 'aprobar';

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConfirmRequirementItemDto)
  items: ConfirmRequirementItemDto[];
}

export class ConfirmRequirementImportDto {
  @IsInt()
  @Min(1)
  careerSubjectId: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConfirmRequirementSectionDto)
  sections: ConfirmRequirementSectionDto[];
}
