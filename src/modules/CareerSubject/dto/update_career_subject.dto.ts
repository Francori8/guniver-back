import { IsInt, IsNumber, IsOptional, Min } from 'class-validator';

export class UpdateCareerSubjectDto {
  // null desasigna el módulo (IsOptional deja pasar null)
  @IsInt()
  @Min(1)
  @IsOptional()
  moduleId?: number | null;

  @IsNumber()
  @Min(0)
  @IsOptional()
  credits?: number;

  @IsInt()
  @Min(1)
  @IsOptional()
  year?: number | null;
}
