import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RootfinService } from './rootfin.service';

@Injectable()
export class RootfinScheduler {
  private readonly logger = new Logger(RootfinScheduler.name);

  constructor(private readonly rootfinService: RootfinService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async handlePendingSyncRetries() {
    try {
      const count = await this.rootfinService.retryPendingAndFailedOrderSyncs();
      if (count > 0) {
        this.logger.log(`Retried and synced ${count} order(s) to Rootfin ERP.`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Rootfin retry scheduler error: ${msg}`);
    }
  }
}
