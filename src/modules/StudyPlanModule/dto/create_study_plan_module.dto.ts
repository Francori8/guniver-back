import { IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { StudyPlanModuleType } from '../study_plan_module.entity';

export class CreateStudyPlanModuleDto {
  @IsInt()
  @Min(1)
  careerId: number;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsInt()
  @IsOptional()
  order?: number;

  @IsEnum(StudyPlanModuleType)
  @IsOptional()
  type?: StudyPlanModuleType;

  @IsNumber()
  @Min(0)
  @IsOptional()
  requiredCredits?: number;
}
