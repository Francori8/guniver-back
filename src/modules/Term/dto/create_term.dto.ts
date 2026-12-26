import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { TermPeriod } from '../term.entity';

export class CreateTermDto {
  @IsInt()
  @Min(1)
  careerId: number;

  // Rango amplio a propósito: se cargan cuatrimestres retroactivos.
  @IsInt()
  @Min(1950)
  @Max(2100)
  year: number;

  @IsEnum(TermPeriod)
  period: TermPeriod;

  @IsString()
  @IsOptional()
  label?: string;
}
