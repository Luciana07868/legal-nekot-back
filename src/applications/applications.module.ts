import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ApplicationsController } from './applications.controller';
import { ApplicationsService } from './applications.service';
import {
  CompanyApplication,
  CompanyApplicationSchema,
} from './schemas/company-application.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CompanyApplication.name, schema: CompanyApplicationSchema },
    ]),
  ],
  controllers: [ApplicationsController],
  providers: [ApplicationsService],
  exports: [ApplicationsService],
})
export class ApplicationsModule {}
