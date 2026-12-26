import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { MaterialType } from '../study_material.entity';

export class UpdateStudyMaterialDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  subjectId?: number;

  @IsEnum(MaterialType)
  @IsOptional()
  type?: MaterialType;

  // IsString y no IsUrl: hay materiales viejos con URLs que IsUrl podría
  // rechazar, y el front reenvía la URL en cada edición.
  @IsString()
  @IsOptional()
  resourceUrl?: string;

  @IsString()
  @IsOptional()
  cloudinaryPublicId?: string;

  @IsString()
  @IsOptional()
  cloudinaryResourceType?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  order?: number;
}
