import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { RootfinController } from './rootfin.controller';
import { RootfinService } from './rootfin.service';
import { RootfinScheduler } from './rootfin.scheduler';

@Module({
  imports: [PrismaModule],
  controllers: [RootfinController],
  providers: [RootfinService, RootfinScheduler],
  exports: [RootfinService],
})
export class RootfinModule {}
