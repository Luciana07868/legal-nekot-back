import { IsIn, IsOptional, IsString } from 'class-validator';
import { ApplicationStatus } from '../schemas/company-application.schema';

const ADMIN_REVIEW_STATUSES = [
  ApplicationStatus.IN_REVIEW,
  ApplicationStatus.APPROVED,
  ApplicationStatus.REJECTED,
] as const;

export class UpdateApplicationStatusDto {
  @IsIn(ADMIN_REVIEW_STATUSES, {
    message: 'status debe ser in_review, approved o rejected',
  })
  status: (typeof ADMIN_REVIEW_STATUSES)[number];

  @IsOptional()
  @IsString()
  adminNotes?: string;
}
