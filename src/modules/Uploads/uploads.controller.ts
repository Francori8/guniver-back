import {
  BadRequestException,
  Controller,
  Post,
  Request,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { isUtf8 } from 'buffer';
import { ApiAuth } from 'src/shared/Decorators/api_auth.decorator';
import { ApiEndpoint } from 'src/shared/Decorators/api_endpoitn_documentation';
import { RoleName } from 'src/shared/Types/roles.enum';
import { getRoleName } from 'src/shared/Types/get-role-name';
import { CloudinaryService } from './cloudinary.service';

const ADMIN_MAX_FILE_SIZE = 20 * 1024 * 1024;
const STUDENT_MAX_FILE_SIZE = 10 * 1024 * 1024;
// Primeros bytes (magic bytes) de cada formato permitido a estudiantes: el
// nombre del archivo lo elige el cliente, así que la extensión sola no alcanza
// para saber qué se está subiendo.
const PDF = [0x25, 0x50, 0x44, 0x46]; // %PDF
const OLE2 = [0xd0, 0xcf, 0x11, 0xe0]; // Office 97-2003 (.doc, .ppt)
const ZIP = [0x50, 0x4b, 0x03, 0x04]; // Office Open XML (.docx, .pptx)
const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47];
const STUDENT_FILE_SIGNATURES: Record<string, number[]> = {
  '.pdf': PDF,
  '.doc': OLE2,
  '.docx': ZIP,
  '.ppt': OLE2,
  '.pptx': ZIP,
  '.jpg': JPEG,
  '.jpeg': JPEG,
  '.png': PNG,
};
// .md y .txt no tienen firma: se exige texto UTF-8 sin bytes nulos, que deja
// afuera binarios renombrados y es la codificación con la que los lee el front.
const STUDENT_TEXT_EXTENSIONS = ['.md', '.txt'];
const STUDENT_ALLOWED_EXTENSIONS = [
  ...Object.keys(STUDENT_FILE_SIGNATURES),
  ...STUDENT_TEXT_EXTENSIONS,
];

function contentMatchesExtension(buffer: Buffer, extension: string): boolean {
  if (STUDENT_TEXT_EXTENSIONS.includes(extension)) {
    return isUtf8(buffer) && !buffer.includes(0);
  }
  const signature = STUDENT_FILE_SIGNATURES[extension];
  return !!signature && signature.every((byte, i) => buffer[i] === byte);
}

@ApiAuth()
@Controller('uploads')
export class UploadsController {
  constructor(private readonly cloudinaryService: CloudinaryService) {}

  @ApiEndpoint({
    summary: 'Subir un archivo',
    description:
      'Sube un archivo a Cloudinary y devuelve la URL resultante, para usarla luego como resourceUrl de un StudyMaterial. Estudiantes tienen límites más estrictos que admins (10MB, solo PDF/docs/imágenes/Markdown/texto) que un admin (20MB, sin restricción de extensión).',
    secured: true,
    responses: [
      { status: 201, description: 'Archivo subido exitosamente' },
      { status: 400, description: 'No se envió ningún archivo, o no cumple los límites' },
    ],
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: ADMIN_MAX_FILE_SIZE },
    }),
  )
  // Cada upload ocupa espacio en Cloudinary aunque después no se cree el
  // material: el límite general (60/min) es demasiado para archivos de 10MB.
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post()
  async upload(@UploadedFile() file: Express.Multer.File | undefined, @Request() req) {
    if (!file) {
      throw new BadRequestException('No se envió ningún archivo');
    }

    const isAdmin = getRoleName(req.user.role) === RoleName.ADMIN;

    if (!isAdmin) {
      if (file.size > STUDENT_MAX_FILE_SIZE) {
        throw new BadRequestException(
          `El archivo supera el límite de ${STUDENT_MAX_FILE_SIZE / 1024 / 1024}MB para uploads de estudiantes`,
        );
      }
      const extension = file.originalname
        .slice(file.originalname.lastIndexOf('.'))
        .toLowerCase();
      if (!STUDENT_ALLOWED_EXTENSIONS.includes(extension)) {
        throw new BadRequestException(
          `Extensión no permitida. Formatos aceptados: ${STUDENT_ALLOWED_EXTENSIONS.join(', ')}`,
        );
      }
      if (!contentMatchesExtension(file.buffer, extension)) {
        throw new BadRequestException(
          STUDENT_TEXT_EXTENSIONS.includes(extension)
            ? `El archivo ${extension} tiene que ser texto en UTF-8. Guardalo con esa codificación o subilo en otro formato.`
            : `El contenido del archivo no corresponde a un ${extension}. Exportalo de nuevo o subilo en otro formato.`,
        );
      }
    }

    return this.cloudinaryService.uploadBuffer(file.buffer, file.originalname);
  }
}
