// src/modules/University/dto/update-university.dto.ts
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class UpdateUniversityDto {
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  name?: string;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  acronym?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  website?: string;

  @IsString()
  @IsOptional()
  phone?: string;
}
