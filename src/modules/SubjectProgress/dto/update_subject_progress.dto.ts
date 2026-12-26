import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { SubjectProgressStatus } from '../subject_progress.entity';

export class UpdateSubjectProgressDto {
  @IsOptional()
  @IsEnum(SubjectProgressStatus)
  status?: SubjectProgressStatus;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10)
  grade?: number;

  @IsOptional()
  @IsBoolean()
  isException?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}
