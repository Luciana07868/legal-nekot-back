import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserDocument, UserRole } from '../users/schemas/user.schema';
import { ApplicationsService } from './applications.service';
import { CreateApplicationDto } from './dto/create-application.dto';
import { FilterApplicationsDto } from './dto/filter-applications.dto';
import { UpdateApplicationStatusDto } from './dto/update-application-status.dto';
import { UpdateApplicationDto } from './dto/update-application.dto';

@Controller('applications')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Post()
  @Roles(UserRole.CLIENT)
  create(
    @CurrentUser() user: UserDocument,
    @Body() createApplicationDto: CreateApplicationDto,
  ) {
    return this.applicationsService.create(user, createApplicationDto);
  }

  @Get('mine')
  @Roles(UserRole.CLIENT)
  findMine(@CurrentUser() user: UserDocument) {
    return this.applicationsService.findMine(user);
  }

  @Get()
  @Roles(UserRole.ADMIN)
  findAll(@Query() filters: FilterApplicationsDto) {
    return this.applicationsService.findAll(filters);
  }

  @Get(':id')
  @Roles(UserRole.CLIENT, UserRole.ADMIN)
  findOne(@Param('id') id: string, @CurrentUser() user: UserDocument) {
    return this.applicationsService.findOne(id, user);
  }

  @Patch(':id')
  @Roles(UserRole.CLIENT)
  updateDraft(
    @Param('id') id: string,
    @CurrentUser() user: UserDocument,
    @Body() updateApplicationDto: UpdateApplicationDto,
  ) {
    return this.applicationsService.updateDraft(id, user, updateApplicationDto);
  }

  @Post(':id/submit')
  @Roles(UserRole.CLIENT)
  submit(@Param('id') id: string, @CurrentUser() user: UserDocument) {
    return this.applicationsService.submit(id, user);
  }

  @Patch(':id/status')
  @Roles(UserRole.ADMIN)
  updateStatus(
    @Param('id') id: string,
    @Body() updateStatusDto: UpdateApplicationStatusDto,
  ) {
    return this.applicationsService.updateStatus(id, updateStatusDto);
  }
}
