import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { User } from '../../users/schemas/user.schema';

export type CompanyApplicationDocument = HydratedDocument<CompanyApplication>;

export enum EntityType {
  LLC = 'LLC',
  SAS = 'SAS',
}

export enum ApplicationStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

@Schema({ _id: false })
export class Partner {
  @Prop({ type: String, required: true, trim: true })
  fullName: string;

  @Prop({ type: String, required: false, trim: true, lowercase: true })
  email?: string;

  @Prop({ type: String, required: false, trim: true })
  documentId?: string;

  @Prop({ type: Number, required: true, min: 0, max: 100 })
  ownershipPercentage: number;
}

export const PartnerSchema = SchemaFactory.createForClass(Partner);

@Schema({
  timestamps: true,
  toJSON: {
    virtuals: true,
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.__v;
      return ret;
    },
  },
})
export class CompanyApplication {
  @Prop({
    type: Types.ObjectId,
    ref: User.name,
    required: true,
    index: true,
  })
  userId: Types.ObjectId;

  @Prop({ type: String, enum: EntityType, required: true })
  entityType: EntityType;

  @Prop({
    type: String,
    enum: ApplicationStatus,
    default: ApplicationStatus.DRAFT,
  })
  status: ApplicationStatus;

  @Prop({ type: String, required: false, trim: true })
  companyName?: string;

  @Prop({ type: [String], default: [] })
  alternativeNames: string[];

  @Prop({ type: String, required: false, trim: true })
  jurisdiction?: string;

  @Prop({ type: String, required: false, trim: true })
  businessActivity?: string;

  @Prop({ type: [PartnerSchema], default: [] })
  partners: Partner[];

  @Prop({ type: String, required: false, trim: true })
  taxNotes?: string;

  @Prop({ type: String, required: false, trim: true })
  adminNotes?: string;

  @Prop({ type: Date, required: false, default: null })
  submittedAt: Date | null;
}

export const CompanyApplicationSchema =
  SchemaFactory.createForClass(CompanyApplication);
