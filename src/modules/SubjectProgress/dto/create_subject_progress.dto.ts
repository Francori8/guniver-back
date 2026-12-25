import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { SubjectProgressStatus } from '../subject_progress.entity';

export class CreateSubjectProgressDto {
  @IsInt()
  @Min(1)
  careerSubjectId: number;

  @IsEnum(SubjectProgressStatus)
  status: SubjectProgressStatus;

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
