import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateSubjectDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  code?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  credits?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  hoursPerWeek?: number;

  @IsArray()
  @IsInt({ each: true })
  careerIds: number[];
}
