import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Headers,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { PhonepeService } from './phonepe.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { RefundPaymentDto } from './dto/refund-payment.dto';
import { Public } from '../auth/decorators/public.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserRole } from '../generated/prisma/client.js';

@Controller('payments/phonepe')
export class PhonepeController {
  constructor(private readonly phonepeService: PhonepeService) {}

  /**
   * Health and diagnostic check for PhonePe configuration and gateway reachability (Admin only)
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @Get('health')
  async checkHealth() {
    return this.phonepeService.getHealthStatus();
  }

  /**
   * Generates a PhonePe payment redirect link for an order (Owner or Admin)
   */
  @UseGuards(JwtAuthGuard)
  @Post('create')
  async createPayment(
    @Body() dto: CreatePaymentDto,
    @CurrentUser() user: { id: string; role: string },
  ) {
    return this.phonepeService.createPayment(dto.orderId, user);
  }

  /**
   * Checks payment status directly from the PhonePe Gateway (Public for redirect confirmation)
   */
  @Public()
  @Get('status/:merchantTransactionId')
  async checkStatus(@Param('merchantTransactionId') merchantTransactionId: string) {
    if (!merchantTransactionId) {
      throw new BadRequestException('Merchant transaction ID is required.');
    }
    return this.phonepeService.checkPaymentStatus(merchantTransactionId);
  }

  /**
   * Receives incoming callback notification from PhonePe (Public, webhook endpoint)
   */
  @Public()
  @Post('callback')
  async handleCallback(
    @Body() body: { response?: string },
    @Headers('x-verify') xVerify: string,
  ) {
    if (!body?.response) {
      throw new BadRequestException('Missing callback response payload.');
    }
    if (!xVerify) {
      throw new BadRequestException('Missing checksum verification header.');
    }

    const success = await this.phonepeService.processCallback(body.response, xVerify);
    return { success };
  }

  /**
   * Placeholder webhook endpoint (additional webhook url configuration fallback)
   */
  @Public()
  @Post('webhook')
  async handleWebhook(
    @Body() body: { response?: string },
    @Headers('x-verify') xVerify: string,
  ) {
    if (!body?.response || !xVerify) {
      throw new BadRequestException('Missing payload or verification header.');
    }
    const success = await this.phonepeService.processCallback(body.response, xVerify);
    return { success };
  }

  /**
   * Issues a refund for a completed order (Admin only)
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @Post('refund')
  async refundPayment(@Body() dto: RefundPaymentDto) {
    return this.phonepeService.processRefund(dto.orderId, dto.amount);
  }
}
