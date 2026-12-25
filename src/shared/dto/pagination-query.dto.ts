import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

// El front todavía pide limit=1000 en las vistas que necesitan "todo" (ver
// TODO.md, paginación pendiente en el admin): bajar este tope sin cambiar
// esas pantallas las rompe.
export const MAX_PAGE_SIZE = 1000;

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  limit?: number = 20;
}
