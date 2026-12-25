import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { TermPeriod } from '../term.entity';

export class UpdateTermDto {
  @IsInt()
  @Min(1950)
  @Max(2100)
  @IsOptional()
  year?: number;

  @IsEnum(TermPeriod)
  @IsOptional()
  period?: TermPeriod;

  @IsString()
  @IsOptional()
  label?: string;
}
