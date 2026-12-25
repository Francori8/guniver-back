import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class ConfirmPlanSubjectRowDto {
  @IsString()
  @IsOptional()
  code: string;

  @IsString()
  @IsNotEmpty()
  subjectName: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  credits: number;

  @IsBoolean()
  @IsOptional()
  excluded: boolean;

  // Si matcheó una Subject existente (por código o nombre), se reusa esa —
  // si no, se crea una nueva con subjectName/code/credits de esta fila.
  @IsInt()
  @Min(1)
  @IsOptional()
  matchedSubjectId?: number;
}

export class ConfirmPlanModuleSectionDto {
  @IsString()
  @IsNotEmpty()
  moduleName: string;

  // Si matcheó un StudyPlanModule existente, se reusa ese — si no, se crea uno
  // nuevo como "obligatorio" (el admin lo ajusta después si corresponde).
  @IsInt()
  @Min(1)
  @IsOptional()
  matchedModuleId?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConfirmPlanSubjectRowDto)
  rows: ConfirmPlanSubjectRowDto[];
}

export class ConfirmStudyPlanImportDto {
  @IsInt()
  @Min(1)
  careerId: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConfirmPlanModuleSectionDto)
  sections: ConfirmPlanModuleSectionDto[];
}
