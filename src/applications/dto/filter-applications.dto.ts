import { IsEnum, IsOptional } from 'class-validator';
import {
  ApplicationStatus,
  EntityType,
} from '../schemas/company-application.schema';

export class FilterApplicationsDto {
  @IsOptional()
  @IsEnum(ApplicationStatus)
  status?: ApplicationStatus;

  @IsOptional()
  @IsEnum(EntityType)
  entityType?: EntityType;
}
