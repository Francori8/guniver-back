import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { TermPeriod } from '../../Term/term.entity';
import type { ImportStatus } from '../academic_history.parser';

const IMPORT_STATUSES: ImportStatus[] = ['cursada', 'aprobada', 'desaprobada'];

export class ConfirmImportRowDto {
  @IsInt()
  @Min(1)
  @IsOptional()
  careerSubjectId?: number;

  @IsIn(IMPORT_STATUSES)
  status: ImportStatus;

  @IsNumber()
  @IsOptional()
  grade?: number;

  @IsBoolean()
  @IsOptional()
  excluded: boolean;
}

export class ConfirmImportTermGroupDto {
  @IsInt()
  @Min(1)
  careerId: number;

  @IsInt()
  @Min(1950)
  @Max(2100)
  year: number;

  @IsEnum(TermPeriod)
  period: TermPeriod;

  @IsInt()
  @Min(1)
  @IsOptional()
  existingTermId?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConfirmImportRowDto)
  rows: ConfirmImportRowDto[];
}

export class ConfirmImportDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConfirmImportTermGroupDto)
  termGroups: ConfirmImportTermGroupDto[];
}
