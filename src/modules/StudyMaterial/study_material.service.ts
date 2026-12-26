import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { StudyMaterialRepository } from './study_material.repository';
import { SubjectRepository } from '../Subject/subject.repository';
import { UserRepository } from '../User/user.repository';
import {
  CloudinaryService,
  CLOUDINARY_UPLOAD_FOLDER,
} from '../Uploads/cloudinary.service';
import { StudyMaterial } from './study_material.entity';
import { StudyMaterialResponseDto } from './dto/study_material.response.dto';
import { CreateStudyMaterialDto } from './dto/create_study_material.dto';
import { UpdateStudyMaterialDto } from './dto/update_study_material.dto';
import { RejectStudyMaterialDto } from './dto/reject_study_material.dto';
import { MaterialStatus, MaterialType } from './study_material.entity';
import { AuditLogService } from '../AuditLog/audit_log.service';
import { AuditAction, AuditEntityType } from '../AuditLog/audit_log.entity';
import { RoleName } from 'src/shared/Types/roles.enum';
import { MailService } from '../Mail/mail.service';

@Injectable()
export class StudyMaterialService {
  constructor(
    private readonly studyMaterialRepository: StudyMaterialRepository,
    private readonly subjectRepository: SubjectRepository,
    private readonly userRepository: UserRepository,
    private readonly cloudinaryService: CloudinaryService,
    private readonly auditLogService: AuditLogService,
    private readonly mailService: MailService,
  ) {}

  /**
   * Un publicId solo puede pertenecer a un material: si no, al borrar o
   * reemplazar uno se borraría en Cloudinary el archivo del otro. A los
   * estudiantes además se les exige que el archivo venga de nuestra carpeta
   * de uploads (POST /uploads).
   */
  private async assertPublicIdUsable(
    publicId: string,
    { isAdmin, excludeId }: { isAdmin: boolean; excludeId?: number },
  ): Promise<void> {
    if (!isAdmin && !publicId.startsWith(`${CLOUDINARY_UPLOAD_FOLDER}/`)) {
      throw new BadRequestException('El archivo no corresponde a un upload de Guniverse');
    }
    const usedBy = await this.studyMaterialRepository.count({
      cloudinaryPublicId: publicId,
      ...(excludeId ? { id: { $ne: excludeId } } : {}),
    });
    if (usedBy > 0) {
      throw new BadRequestException('Ese archivo ya está asociado a otro material');
    }
  }

  /** Borra el archivo de Cloudinary salvo que otro material lo siga usando. */
  private async destroyFileIfUnused(m: StudyMaterial, publicId?: string, resourceType?: string) {
    if (!publicId || !resourceType) return;
    const usedByOthers = await this.studyMaterialRepository.count({
      cloudinaryPublicId: publicId,
      id: { $ne: m.id },
    });
    if (usedByOthers === 0) {
      await this.cloudinaryService.destroy(publicId, resourceType);
    }
  }

  // El email de quien subió el material solo lo ven los admins (cola de
  // moderación): al resto de los estudiantes les alcanza con el nombre.
  toResponseDto(
    m: StudyMaterial,
    { includeUploaderEmail = false }: { includeUploaderEmail?: boolean } = {},
  ): StudyMaterialResponseDto {
    return new StudyMaterialResponseDto({
      id: m.id,
      title: m.title,
      description: m.description,
      subject: m.subject
        ? { id: m.subject.id, name: (m.subject as any).name }
        : undefined,
      type: m.type,
      resourceUrl: m.resourceUrl,
      cloudinaryPublicId: m.cloudinaryPublicId,
      cloudinaryResourceType: m.cloudinaryResourceType,
      deletedAt: m.deletedAt,
      order: m.order,
      viewCount: m.viewCount,
      downloadCount: m.downloadCount,
      uploadedBy: m.uploadedBy
        ? {
            id: m.uploadedBy.id,
            email: includeUploaderEmail ? (m.uploadedBy as any).email : undefined,
            firstName: (m.uploadedBy as any).firstName,
            lastName: (m.uploadedBy as any).lastName,
          }
        : undefined,
      status: m.status,
      isOfficial: m.isOfficial,
      rejectionReason: m.rejectionReason,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
    });
  }

  async create(
    createDto: CreateStudyMaterialDto,
    uploadedById: number,
  ): Promise<StudyMaterialResponseDto> {
    const subject = await this.subjectRepository.findOne(createDto.subjectId);
    if (!subject)
      throw new NotFoundException(`Subject ${createDto.subjectId} not found`);

    const user = await this.userRepository.findByIdWithRole(uploadedById);
    if (!user)
      throw new NotFoundException(`User ${uploadedById} not found`);

    const isAdmin = user.role.name === RoleName.ADMIN;

    if (createDto.cloudinaryPublicId) {
      await this.assertPublicIdUsable(createDto.cloudinaryPublicId, { isAdmin });
    }

    const order =
      createDto.order ??
      (await this.studyMaterialRepository.getNextOrder(
        createDto.subjectId,
        createDto.type as MaterialType,
      ));

    const material = this.studyMaterialRepository.create({
      title: createDto.title,
      description: createDto.description,
      subject,
      type: createDto.type as MaterialType,
      resourceUrl: createDto.resourceUrl,
      cloudinaryPublicId: createDto.cloudinaryPublicId,
      cloudinaryResourceType: createDto.cloudinaryResourceType,
      uploadedBy: user,
      order,
      status: isAdmin ? MaterialStatus.APPROVED : MaterialStatus.PENDING,
      isOfficial: isAdmin,
    } as any);

    await this.studyMaterialRepository.save(material);
    await this.auditLogService.log(
      uploadedById,
      AuditAction.CREATE,
      AuditEntityType.STUDY_MATERIAL,
      material.id,
    );

    if (!isAdmin) {
      await this.mailService.sendMaterialPendingNotification({
        title: material.title,
        uploaderFirstName: user.firstName,
        uploaderLastName: user.lastName,
        subjectName: (subject as any).name,
      });
    }

    return this.toResponseDto(material);
  }

  async findAll(filters?: {
    subjectId?: number;
    type?: string;
    uploaderId?: number;
    popular?: boolean;
    onlyApproved?: boolean;
    viewerId?: number;
  }): Promise<StudyMaterialResponseDto[]> {
    if (filters?.subjectId && filters?.type) {
      const list = await this.studyMaterialRepository.findByTypeAndSubject(
        filters.subjectId,
        filters.type as MaterialType,
        filters.onlyApproved,
      );
      return list.map((m) => this.toResponseDto(m));
    }

    if (filters?.subjectId) {
      const list = await this.studyMaterialRepository.findBySubject(
        filters.subjectId,
        filters.onlyApproved,
      );
      return list.map((m) => this.toResponseDto(m));
    }

    if (filters?.uploaderId) {
      // Los aportes pendientes o rechazados solo los ve su autor (o un admin).
      const isOwnList = filters.uploaderId === filters.viewerId;
      const list = await this.studyMaterialRepository.findByUploader(
        filters.uploaderId,
        !!filters.onlyApproved && !isOwnList,
      );
      return list.map((m) => this.toResponseDto(m));
    }

    if (filters?.popular) {
      const list = await this.studyMaterialRepository.findPopular();
      return list.map((m) => this.toResponseDto(m));
    }

    const list = await this.studyMaterialRepository.find(
      {
        deletedAt: null,
        ...(filters?.onlyApproved ? { status: MaterialStatus.APPROVED } : {}),
      },
      { populate: ['subject', 'uploadedBy'], orderBy: { type: 'ASC', order: 'ASC' } },
    );
    return list.map((m) => this.toResponseDto(m));
  }

  async findPending(): Promise<StudyMaterialResponseDto[]> {
    const list = await this.studyMaterialRepository.findPending();
    return list.map((m) => this.toResponseDto(m, { includeUploaderEmail: true }));
  }

  async approve(id: number, actorUserId: number): Promise<StudyMaterialResponseDto> {
    const m = await this.studyMaterialRepository.findOne(id, {
      populate: ['subject', 'uploadedBy'],
    });
    if (!m)
      throw new NotFoundException(`StudyMaterial with ID ${id} not found`);
    if (m.status !== MaterialStatus.PENDING) {
      throw new BadRequestException('Este material ya fue revisado');
    }

    m.status = MaterialStatus.APPROVED;
    m.rejectionReason = undefined;
    await this.studyMaterialRepository.save(m);
    await this.auditLogService.log(
      actorUserId,
      AuditAction.APPROVE,
      AuditEntityType.STUDY_MATERIAL,
      id,
    );
    return this.toResponseDto(m);
  }

  async reject(
    id: number,
    dto: RejectStudyMaterialDto,
    actorUserId: number,
  ): Promise<StudyMaterialResponseDto> {
    const m = await this.studyMaterialRepository.findOne(id, {
      populate: ['subject', 'uploadedBy'],
    });
    if (!m)
      throw new NotFoundException(`StudyMaterial with ID ${id} not found`);
    if (m.status !== MaterialStatus.PENDING) {
      throw new BadRequestException('Este material ya fue revisado');
    }

    m.status = MaterialStatus.REJECTED;
    m.rejectionReason = dto.reason;
    await this.studyMaterialRepository.save(m);
    // Un aporte rechazado no se publica nunca: su archivo no tiene por qué
    // seguir ocupando espacio en Cloudinary.
    await this.destroyFileIfUnused(m, m.cloudinaryPublicId, m.cloudinaryResourceType);
    await this.auditLogService.log(
      actorUserId,
      AuditAction.REJECT,
      AuditEntityType.STUDY_MATERIAL,
      id,
      dto.reason ? { reason: dto.reason } : undefined,
    );
    return this.toResponseDto(m);
  }

  async findTrash(): Promise<StudyMaterialResponseDto[]> {
    const list = await this.studyMaterialRepository.findTrash();
    return list.map((m) => this.toResponseDto(m));
  }

  async findOne(
    id: number,
    viewer: { userId: number; isAdmin: boolean },
  ): Promise<StudyMaterialResponseDto> {
    const m = await this.studyMaterialRepository.findOne(id, {
      populate: ['subject', 'uploadedBy'],
    });
    if (!m)
      throw new NotFoundException(`StudyMaterial with ID ${id} not found`);

    // Para un estudiante, un material pendiente/rechazado de otro o uno en la
    // papelera no existe (404, sin confirmar que el id es válido).
    if (!viewer.isAdmin) {
      const isOwn = m.uploadedBy?.id === viewer.userId;
      const visible =
        !m.deletedAt && (m.status === MaterialStatus.APPROVED || isOwn);
      if (!visible)
        throw new NotFoundException(`StudyMaterial with ID ${id} not found`);
    }
    return this.toResponseDto(m, { includeUploaderEmail: viewer.isAdmin });
  }

  async update(
    id: number,
    updates: UpdateStudyMaterialDto,
    actorUserId: number,
  ): Promise<StudyMaterialResponseDto> {
    const m = await this.studyMaterialRepository.findOne(id, {
      populate: ['subject', 'uploadedBy'],
    });
    if (!m)
      throw new NotFoundException(`StudyMaterial with ID ${id} not found`);

    if (updates.subjectId) {
      const subject = await this.subjectRepository.findOne(updates.subjectId);
      if (!subject)
        throw new NotFoundException(`Subject ${updates.subjectId} not found`);
      m.subject = subject;
    }

    const replacingFile =
      updates.cloudinaryPublicId &&
      updates.cloudinaryPublicId !== m.cloudinaryPublicId;
    const oldPublicId = m.cloudinaryPublicId;
    const oldResourceType = m.cloudinaryResourceType;

    if (replacingFile) {
      await this.assertPublicIdUsable(updates.cloudinaryPublicId!, {
        isAdmin: true,
        excludeId: m.id,
      });
    }

    const { subjectId, ...rest } = updates;
    this.studyMaterialRepository.assign(m, rest as any, { ignoreUndefined: true });
    await this.studyMaterialRepository.save(m);

    if (replacingFile) {
      await this.destroyFileIfUnused(m, oldPublicId, oldResourceType);
    }

    await this.auditLogService.log(
      actorUserId,
      AuditAction.UPDATE,
      AuditEntityType.STUDY_MATERIAL,
      m.id,
    );

    return this.toResponseDto(m);
  }

  async reorder(items: { id: number; order: number }[]): Promise<void> {
    for (const item of items) {
      const m = await this.studyMaterialRepository.findOne(item.id);
      if (!m) continue;
      m.order = item.order;
    }
    await this.studyMaterialRepository.em.flush();
  }

  async registerView(id: number): Promise<void> {
    const m = await this.studyMaterialRepository.findOne(id);
    if (!m)
      throw new NotFoundException(`StudyMaterial with ID ${id} not found`);
    m.viewCount += 1;
    await this.studyMaterialRepository.save(m);
  }

  async registerDownload(id: number): Promise<void> {
    const m = await this.studyMaterialRepository.findOne(id);
    if (!m)
      throw new NotFoundException(`StudyMaterial with ID ${id} not found`);
    m.downloadCount += 1;
    await this.studyMaterialRepository.save(m);
  }

  async delete(id: number, actorUserId: number): Promise<void> {
    const m = await this.studyMaterialRepository.findOne(id);
    if (!m)
      throw new NotFoundException(`StudyMaterial with ID ${id} not found`);
    m.deletedAt = new Date();
    await this.studyMaterialRepository.save(m);
    await this.auditLogService.log(
      actorUserId,
      AuditAction.DELETE,
      AuditEntityType.STUDY_MATERIAL,
      id,
    );
  }

  async restore(id: number, actorUserId: number): Promise<StudyMaterialResponseDto> {
    const m = await this.studyMaterialRepository.findOne(id, {
      populate: ['subject', 'uploadedBy'],
    });
    if (!m)
      throw new NotFoundException(`StudyMaterial with ID ${id} not found`);
    m.deletedAt = undefined;
    await this.studyMaterialRepository.save(m);
    await this.auditLogService.log(
      actorUserId,
      AuditAction.UPDATE,
      AuditEntityType.STUDY_MATERIAL,
      id,
      { restored: true },
    );
    return this.toResponseDto(m);
  }

  async permanentDelete(id: number, actorUserId: number): Promise<void> {
    const m = await this.studyMaterialRepository.findOne(id);
    if (!m)
      throw new NotFoundException(`StudyMaterial with ID ${id} not found`);

    await this.destroyFileIfUnused(m, m.cloudinaryPublicId, m.cloudinaryResourceType);

    await this.studyMaterialRepository.removeAndFlush(m);
    await this.auditLogService.log(
      actorUserId,
      AuditAction.DELETE,
      AuditEntityType.STUDY_MATERIAL,
      id,
      { permanent: true },
    );
  }
}
