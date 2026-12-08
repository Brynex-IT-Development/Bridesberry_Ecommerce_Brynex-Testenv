import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { RootfinSyncStatus } from '../generated/prisma/client.js';
import {
  NormalizedRootfinProduct,
  RootfinBillPayload,
  RootfinProductRaw,
  RootfinSyncResult,
  normalizeRootfinProduct,
} from './rootfin.types';

export interface RootfinRuntimeConfig {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  authHeader: string;
  productsPath: string;
  ordersPath: string;
  timeoutMs: number;
}

@Injectable()
export class RootfinService {
  private readonly logger = new Logger(RootfinService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  getConfig(): RootfinRuntimeConfig {
    const enabledRaw = this.configService.get<string>('ROOTFIN_ENABLED') ?? 'true';
    const baseUrl = (
      this.configService.get<string>('ROOTFIN_API_URL') ||
      'https://jewels.brynexapparels.in/api/public'
    ).replace(/\/+$/, '');
    const apiKey =
      this.configService.get<string>('ROOTFIN_API_KEY') ||
      this.configService.get<string>('PUBLIC_API_KEY') ||
      '';
    const authHeader =
      this.configService.get<string>('ROOTFIN_AUTH_HEADER') || 'x-api-key';
    const rawProductsPath =
      this.configService.get<string>('ROOTFIN_PRODUCTS_PATH') || '/products';
    const rawOrdersPath =
      this.configService.get<string>('ROOTFIN_ORDERS_PATH') ||
      this.configService.get<string>('ROOTFIN_ORDERS_ENDPOINT') ||
      '/orders';
    const timeoutMs = Number(
      this.configService.get<string>('ROOTFIN_TIMEOUT_MS') || '10000',
    );

    return {
      enabled: enabledRaw.toLowerCase() !== 'false',
      baseUrl,
      apiKey,
      authHeader,
      productsPath: rawProductsPath.startsWith('/')
        ? rawProductsPath
        : `/${rawProductsPath}`,
      ordersPath: rawOrdersPath.startsWith('/')
        ? rawOrdersPath
        : `/${rawOrdersPath}`,
      timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 10000,
    };
  }

  getHealthStatus() {
    const cfg = this.getConfig();
    return {
      enabled: cfg.enabled,
      configured: Boolean(cfg.baseUrl && cfg.apiKey),
      baseUrl: cfg.baseUrl,
      productsPath: cfg.productsPath,
      ordersPath: cfg.ordersPath,
      authHeader: cfg.authHeader,
    };
  }

  private buildHeaders(cfg: RootfinRuntimeConfig): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (cfg.apiKey) {
      headers[cfg.authHeader] = cfg.apiKey;
    }
    return headers;
  }

  /**
   * Look up a product in Rootfin ERP by SKU or barcode.
   * Supports both single-product responses (?sku=...) and list responses ({ products: [...] }).
   */
  async lookupProductBySku(rawSku: string): Promise<NormalizedRootfinProduct> {
    const sku = (rawSku || '').trim();
    if (!sku) {
      throw new BadRequestException('SKU query parameter is required.');
    }

    const cfg = this.getConfig();
    if (!cfg.enabled) {
      throw new ServiceUnavailableException('Rootfin integration is disabled.');
    }

    const lookupUrl = `${cfg.baseUrl}${cfg.productsPath}?sku=${encodeURIComponent(sku)}`;

    let data: unknown;
    try {
      const response = await fetch(lookupUrl, {
        method: 'GET',
        headers: this.buildHeaders(cfg),
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });

      if (response.status === 404) {
        throw new NotFoundException(`SKU "${sku}" was not found in Rootfin ERP.`);
      }

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        this.logger.warn(
          `Rootfin product lookup returned HTTP ${response.status} for SKU ${sku}: ${text.slice(0, 200)}`,
        );
        throw new ServiceUnavailableException(
          `Rootfin ERP returned HTTP ${response.status} while looking up SKU "${sku}".`,
        );
      }

      data = await response.json();
    } catch (err: unknown) {
      if (
        err instanceof BadRequestException ||
        err instanceof NotFoundException ||
        err instanceof ServiceUnavailableException
      ) {
        throw err;
      }
      const message = err instanceof Error ? err.message : 'Unknown network error';
      this.logger.error(`Rootfin product lookup failed for SKU ${sku}: ${message}`);
      throw new ServiceUnavailableException(
        `Unable to reach Rootfin ERP: ${message}`,
      );
    }

    const matched = this.extractMatchingProduct(data, sku);
    if (!matched) {
      throw new NotFoundException(`SKU "${sku}" was not found in Rootfin ERP.`);
    }

    return normalizeRootfinProduct(matched, sku);
  }

  private extractMatchingProduct(
    payload: unknown,
    sku: string,
  ): RootfinProductRaw | null {
    if (!payload || typeof payload !== 'object') return null;

    const lowerSku = sku.toLowerCase();
    const record = payload as Record<string, unknown>;

    const candidates: unknown[] = Array.isArray(payload)
      ? payload
      : Array.isArray(record.products)
        ? record.products
        : Array.isArray(record.items)
          ? record.items
          : Array.isArray(record.data)
            ? record.data
            : [];

    if (candidates.length > 0) {
      const exact = candidates.find((item) => {
        if (!item || typeof item !== 'object') return false;
        const r = item as RootfinProductRaw;
        const code = String(r.sku || r.itemCode || r.barcode || '')
          .trim()
          .toLowerCase();
        return code === lowerSku;
      });
      return (exact as RootfinProductRaw) || null;
    }

    const single =
      (record.data && !Array.isArray(record.data) && typeof record.data === 'object'
        ? (record.data as RootfinProductRaw)
        : undefined) ||
      (record.product as RootfinProductRaw | undefined) ||
      (record.item as RootfinProductRaw | undefined) ||
      (record as RootfinProductRaw);

    if (
      single &&
      (single.sku ||
        single.itemCode ||
        single.barcode ||
        single.name ||
        single.itemName ||
        single.isGroup ||
        Array.isArray(single.variants))
    ) {
      return single;
    }

    return null;
  }

  /**
   * Idempotently syncs a confirmed/paid order to Rootfin ERP to deduct stock and generate a sales bill.
   * Never throws into customer checkout; persists sync status & error on the Order row for retry.
   */
  async syncOrderToRootfin(orderId: string): Promise<RootfinSyncResult> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        customer: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    });

    if (!order) {
      return { success: false, error: 'Order not found', orderRef: orderId };
    }

    if (order.rootfinSyncStatus === RootfinSyncStatus.SYNCED && order.rootfinBillId) {
      return {
        success: true,
        duplicate: true,
        billId: order.rootfinBillId,
        orderRef: order.orderNumber,
      };
    }

    const cfg = this.getConfig();
    if (!cfg.enabled) {
      return {
        success: false,
        error: 'Rootfin integration disabled',
        orderRef: order.orderNumber,
      };
    }

    if (!cfg.apiKey) {
      const errMsg = 'ROOTFIN_API_KEY is not configured';
      this.logger.warn(`Rootfin sync skipped for ${order.orderNumber}: ${errMsg}`);
      await this.prisma.order.update({
        where: { id: order.id },
        data: {
          rootfinSyncStatus: RootfinSyncStatus.FAILED,
          rootfinSyncError: errMsg,
          rootfinSyncAttempts: { increment: 1 },
        },
      });
      return { success: false, error: errMsg, orderRef: order.orderNumber };
    }

    const shipping = (order.shippingAddress as Record<string, unknown> | null) || {};
    const customerName =
      [shipping.firstName, shipping.lastName].filter(Boolean).join(' ').trim() ||
      [order.customer?.firstName, order.customer?.lastName]
        .filter(Boolean)
        .join(' ')
        .trim() ||
      'Online Customer';
    const customerPhone =
      typeof shipping.phone === 'string' && shipping.phone.trim()
        ? shipping.phone.trim()
        : '9999999999';
    const paymentReference =
      order.paymentReference ||
      order.phonepeTransactionId ||
      order.merchantTransactionId ||
      `PAY-${order.orderNumber}`;

    const payload: RootfinBillPayload = {
      orderRef: order.orderNumber,
      customer: customerName,
      customerPhone,
      paymentReference,
      items: order.items.map((item) => ({
        sku: item.sku,
        quantity: item.quantity,
      })),
    };

    const ordersUrl = `${cfg.baseUrl}${cfg.ordersPath}`;

    try {
      const response = await fetch(ordersUrl, {
        method: 'POST',
        headers: this.buildHeaders(cfg),
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });

      const responseText = await response.text();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = responseText ? (JSON.parse(responseText) as Record<string, unknown>) : {};
      } catch {
        parsed = { raw: responseText };
      }

      if (!response.ok) {
        const errMsg =
          (typeof parsed.message === 'string' && parsed.message) ||
          (typeof parsed.error === 'string' && parsed.error) ||
          `HTTP ${response.status}: ${responseText.slice(0, 200)}`;
        this.logger.error(
          `Rootfin order sync failed for ${order.orderNumber}: ${errMsg}`,
        );
        await this.prisma.order.update({
          where: { id: order.id },
          data: {
            rootfinSyncStatus: RootfinSyncStatus.FAILED,
            rootfinSyncError: errMsg.slice(0, 500),
            rootfinSyncAttempts: { increment: 1 },
          },
        });
        return {
          success: false,
          statusCode: response.status,
          error: errMsg,
          orderRef: order.orderNumber,
        };
      }

      const dataObj =
        parsed.data && typeof parsed.data === 'object'
          ? (parsed.data as Record<string, unknown>)
          : {};
      const billId = String(
        parsed.billId ||
          parsed.invoiceId ||
          parsed.invoiceNumber ||
          parsed.billNumber ||
          dataObj.billId ||
          dataObj.invoiceId ||
          dataObj.invoiceNumber ||
          dataObj.id ||
          parsed.id ||
          order.orderNumber,
      );

      await this.prisma.order.update({
        where: { id: order.id },
        data: {
          rootfinBillId: billId,
          rootfinSyncStatus: RootfinSyncStatus.SYNCED,
          rootfinSyncedAt: new Date(),
          rootfinSyncError: null,
          rootfinSyncAttempts: { increment: 1 },
        },
      });

      this.logger.log(
        `Rootfin order sync succeeded for ${order.orderNumber} (Bill ID: ${billId})`,
      );

      return {
        success: true,
        duplicate: Boolean(parsed.duplicate),
        billId,
        statusCode: response.status,
        orderRef: order.orderNumber,
      };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Network error';
      this.logger.error(
        `Rootfin order sync network error for ${order.orderNumber}: ${errMsg}`,
      );
      await this.prisma.order.update({
        where: { id: order.id },
        data: {
          rootfinSyncStatus: RootfinSyncStatus.FAILED,
          rootfinSyncError: errMsg.slice(0, 500),
          rootfinSyncAttempts: { increment: 1 },
        },
      });
      return {
        success: false,
        error: errMsg,
        orderRef: order.orderNumber,
      };
    }
  }

  /**
   * Retries confirmed/paid orders whose Rootfin sync is still PENDING or FAILED (< 5 attempts).
   */
  async retryPendingAndFailedOrderSyncs(): Promise<number> {
    const cfg = this.getConfig();
    if (!cfg.enabled || !cfg.apiKey) return 0;

    const ordersToRetry = await this.prisma.order.findMany({
      where: {
        OR: [{ paymentStatus: 'PAID' }, { status: 'CONFIRMED' }],
        rootfinSyncStatus: {
          in: [RootfinSyncStatus.PENDING, RootfinSyncStatus.FAILED],
        },
        rootfinSyncAttempts: { lt: 5 },
      },
      select: { id: true },
      take: 20,
      orderBy: { createdAt: 'asc' },
    });

    let synced = 0;
    for (const order of ordersToRetry) {
      const result = await this.syncOrderToRootfin(order.id);
      if (result.success) synced++;
    }
    return synced;
  }
}
