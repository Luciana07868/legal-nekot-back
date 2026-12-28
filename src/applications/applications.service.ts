import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { UserDocument, UserRole } from '../users/schemas/user.schema';
import { CreateApplicationDto } from './dto/create-application.dto';
import { FilterApplicationsDto } from './dto/filter-applications.dto';
import { UpdateApplicationStatusDto } from './dto/update-application-status.dto';
import { UpdateApplicationDto } from './dto/update-application.dto';
import {
  ApplicationStatus,
  CompanyApplication,
  CompanyApplicationDocument,
} from './schemas/company-application.schema';

@Injectable()
export class ApplicationsService {
  constructor(
    @InjectModel(CompanyApplication.name)
    private readonly applicationModel: Model<CompanyApplicationDocument>,
  ) {}

  async create(user: UserDocument, dto: CreateApplicationDto) {
    const application = new this.applicationModel({
      ...dto,
      userId: user._id,
      status: ApplicationStatus.DRAFT,
      submittedAt: null,
    });

    const saved = await application.save();
    return this.serializeForUser(saved, user.role === UserRole.ADMIN);
  }

  async findMine(user: UserDocument) {
    const applications = await this.applicationModel
      .find({ userId: user._id })
      .sort({ createdAt: -1 })
      .exec();

    const isAdmin = user.role === UserRole.ADMIN;
    return applications.map((app) => this.serializeForUser(app, isAdmin));
  }

  async findOne(id: string, user: UserDocument) {
    const application = await this.findByIdOrFail(id);
    const isAdmin = user.role === UserRole.ADMIN;

    if (!isAdmin && application.userId.toString() !== user.id) {
      throw new ForbiddenException(
        'No tienes permisos para ver esta solicitud',
      );
    }

    return this.serializeForUser(application, isAdmin);
  }

  async updateDraft(
    id: string,
    user: UserDocument,
    dto: UpdateApplicationDto,
  ) {
    const application = await this.findOwnedDraftOrFail(id, user);

    Object.assign(application, dto);
    const updated = await application.save();

    return this.serializeForUser(updated, user.role === UserRole.ADMIN);
  }

  async submit(id: string, user: UserDocument) {
    const application = await this.findOwnedDraftOrFail(id, user);

    const missingFields: string[] = [];
    if (!application.companyName?.trim()) {
      missingFields.push('companyName');
    }
    if (!application.entityType) {
      missingFields.push('entityType');
    }
    if (!application.jurisdiction?.trim()) {
      missingFields.push('jurisdiction');
    }

    if (missingFields.length > 0) {
      throw new BadRequestException(
        `Campos mínimos requeridos para enviar la solicitud: ${missingFields.join(', ')}`,
      );
    }

    application.status = ApplicationStatus.SUBMITTED;
    application.submittedAt = new Date();

    const saved = await application.save();
    return this.serializeForUser(saved, user.role === UserRole.ADMIN);
  }

  async findAll(filters: FilterApplicationsDto) {
    const query: Record<string, unknown> = {};
    if (filters.status) {
      query.status = filters.status;
    }
    if (filters.entityType) {
      query.entityType = filters.entityType;
    }

    return this.applicationModel
      .find(query)
      .populate('userId', 'name email username')
      .sort({ createdAt: -1 })
      .exec();
  }

  async updateStatus(id: string, dto: UpdateApplicationStatusDto) {
    const application = await this.findByIdOrFail(id);

    application.status = dto.status;
    if (dto.adminNotes !== undefined) {
      application.adminNotes = dto.adminNotes;
    }

    const saved = await application.save();
    return saved.populate('userId', 'name email username');
  }

  private async findByIdOrFail(
    id: string,
  ): Promise<CompanyApplicationDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('ID de solicitud inválido');
    }

    const application = await this.applicationModel.findById(id).exec();
    if (!application) {
      throw new NotFoundException('Solicitud no encontrada');
    }

    return application;
  }

  private async findOwnedDraftOrFail(
    id: string,
    user: UserDocument,
  ): Promise<CompanyApplicationDocument> {
    const application = await this.findByIdOrFail(id);

    if (application.userId.toString() !== user.id) {
      throw new ForbiddenException(
        'Solo el dueño de la solicitud puede modificarla',
      );
    }

    if (application.status !== ApplicationStatus.DRAFT) {
      throw new BadRequestException(
        'Solo se pueden modificar o enviar solicitudes en estado borrador (draft)',
      );
    }

    return application;
  }

  private serializeForUser(
    application: CompanyApplicationDocument,
    isAdmin: boolean,
  ): Record<string, unknown> {
    const obj = application.toJSON() as unknown as Record<string, unknown>;
    if (!isAdmin) {
      delete obj.adminNotes;
    }
    return obj;
  }
}
