import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../generated/prisma/client.js';
import { RootfinService } from './rootfin.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
@Controller('rootfin')
export class RootfinController {
  constructor(private readonly rootfinService: RootfinService) {}

  @Get('status')
  getStatus() {
    return this.rootfinService.getHealthStatus();
  }

  @Get('products/lookup')
  async lookupProduct(@Query('sku') sku: string) {
    return this.rootfinService.lookupProductBySku(sku);
  }

  @Post('orders/:orderId/sync')
  @HttpCode(HttpStatus.OK)
  async syncOrder(@Param('orderId') orderId: string) {
    return this.rootfinService.syncOrderToRootfin(orderId);
  }
}
