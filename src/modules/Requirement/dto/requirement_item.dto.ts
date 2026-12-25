import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import { RequirementItemType } from '../requirement_item.entity';

export class RequirementItemInputDto {
  @IsEnum(RequirementItemType)
  type: RequirementItemType;

  @IsInt()
  @Min(1)
  @IsOptional()
  targetCareerSubjectId?: number;

  @IsInt()
  @Min(1)
  @IsOptional()
  targetModuleId?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  requiredCredits?: number;
}

export class SaveRequirementGroupDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RequirementItemInputDto)
  items: RequirementItemInputDto[];
}
