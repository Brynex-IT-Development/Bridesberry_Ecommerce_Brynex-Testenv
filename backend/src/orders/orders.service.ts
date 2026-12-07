import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StockTransactionType, Prisma } from '../generated/prisma/client.js';
import { EmailService } from '../email/email.service';
import { RootfinService } from '../rootfin/rootfin.service';

export interface CreateOrderItemDto {
  productId: string;
  variantId?: string;
  name: string;
  sku: string;
  variantName?: string;
  quantity: number;
  price: number;
}

export interface CreateOrderDto {
  subtotal: number;
  taxTotal: number;
  shippingCharge?: number;
  discountAmount?: number;
  total: number;
  shippingAddress: any;
  billingAddress: any;
  notes?: string;
  items: CreateOrderItemDto[];
}

const SAFE_CUSTOMER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly rootfinService?: RootfinService,
  ) {}

  async create(
    customerId: string,
    dto: CreateOrderDto,
    options: { isAdmin?: boolean } = {},
  ) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Order must contain at least one item.');
    }

    const order = await this.prisma.$transaction(async (tx) => {
      // Look up authoritative products & variants from DB (never trust client-submitted prices)
      const productIds = Array.from(new Set(dto.items.map((i) => i.productId)));
      const products = await tx.product.findMany({
        where: { id: { in: productIds } },
        include: { variants: true },
      });
      const productMap = new Map(products.map((p) => [p.id, p]));

      const resolvedItems: {
        productId: string;
        variantId?: string;
        name: string;
        sku: string;
        variantName?: string;
        quantity: number;
        price: number;
      }[] = [];

      let computedSubtotal = 0;

      for (const item of dto.items) {
        if (!Number.isInteger(item.quantity) || item.quantity < 1) {
          throw new BadRequestException('Item quantity must be a positive integer.');
        }

        const product = productMap.get(item.productId);
        if (!product) {
          throw new BadRequestException(`Product ${item.productId} not found.`);
        }

        let matchedVariant: (typeof product.variants)[number] | undefined;
        if (item.variantId) {
          matchedVariant = product.variants.find((v) => v.id === item.variantId);
          if (!matchedVariant) {
            throw new BadRequestException(
              `Variant ${item.variantId} does not belong to product ${product.name}.`,
            );
          }
        }

        const unitPrice =
          matchedVariant?.sellingPrice != null
            ? Number(matchedVariant.sellingPrice)
            : Number(product.sellingPrice);

        computedSubtotal += unitPrice * item.quantity;

        resolvedItems.push({
          productId: product.id,
          variantId: matchedVariant?.id,
          name: product.name,
          sku: matchedVariant?.sku || product.sku,
          variantName: matchedVariant?.name ?? item.variantName,
          quantity: item.quantity,
          price: unitPrice,
        });
      }

      computedSubtotal = Number(computedSubtotal.toFixed(2));

      // Compute authoritative shipping, tax, and discount
      const shippingSettings = await tx.shippingSettings.findFirst();
      const freeThreshold = Number(shippingSettings?.freeShippingThreshold ?? 2000);
      const standardCharge = Number(shippingSettings?.standardShippingCharge ?? 100);
      const requestedShipping = Math.max(0, Number(dto.shippingCharge ?? 0));

      let computedShippingCharge: number;
      let computedTaxTotal: number;
      let computedDiscountAmount: number;

      if (options.isAdmin) {
        computedShippingCharge = requestedShipping;
        computedTaxTotal = Math.max(0, Number(dto.taxTotal ?? 0));
        computedDiscountAmount = Math.max(
          0,
          Math.min(Number(dto.discountAmount ?? 0), computedSubtotal),
        );
      } else {
        computedShippingCharge =
          computedSubtotal >= freeThreshold
            ? requestedShipping
            : Math.max(requestedShipping, standardCharge);
        computedTaxTotal = 0; // Storefront prices are tax-inclusive
        computedDiscountAmount = 0;
      }

      const computedTotal = Math.max(
        0,
        Number(
          (
            computedSubtotal +
            computedTaxTotal +
            computedShippingCharge -
            computedDiscountAmount
          ).toFixed(2),
        ),
      );

      // Generate a unique order number
      const orderCount = await tx.order.count();
      const orderNumber = `ORD-${Date.now()}-${String(orderCount + 1).padStart(4, '0')}`;

      // Create order with server-authoritative prices, set to PENDING_PAYMENT
      return tx.order.create({
        data: {
          orderNumber,
          customerId,
          status: 'PENDING_PAYMENT',
          paymentStatus: 'PENDING',
          subtotal: computedSubtotal,
          taxTotal: computedTaxTotal,
          shippingCharge: computedShippingCharge,
          discountAmount: computedDiscountAmount,
          total: computedTotal,
          shippingAddress: dto.shippingAddress as Prisma.InputJsonValue,
          billingAddress: dto.billingAddress as Prisma.InputJsonValue,
          notes: dto.notes,
          items: {
            create: resolvedItems,
          },
        },
        include: {
          items: true,
        },
      });
    });

    // Try sending booking emails out-of-transaction (async/non-blocking)
    try {
      const customer = await this.prisma.user.findUnique({
        where: { id: customerId },
      });
      if (customer) {
        // Send order confirmation to customer
        await this.emailService.sendOrderConfirmation(order, customer);
        // Send alert to administrator
        await this.emailService.sendAdminOrderNotification(order, customer);
      }
    } catch (err) {
      // Log notification error but do not disrupt order completion
      console.error('Failed to dispatch order notification emails:', err);
    }

    return order;
  }

  async findMyOrders(customerId: string) {
    return this.prisma.order.findMany({
      where: { customerId },
      include: {
        items: {
          include: {
            product: {
              include: {
                images: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(idOrNumber: string, user: { id: string; role: string }) {
    const cleanId = idOrNumber ? idOrNumber.replace(/^#/, '').trim() : '';
    const order = await this.prisma.order.findFirst({
      where: {
        OR: [
          { id: idOrNumber },
          ...(cleanId ? [{ id: cleanId }, { orderNumber: idOrNumber }, { orderNumber: cleanId }, { orderNumber: `#${cleanId}` }] : []),
        ],
      },
      include: {
        items: {
          include: {
            product: {
              include: {
                images: true,
              },
            },
          },
        },
        customer: {
          select: SAFE_CUSTOMER_SELECT,
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Order ${idOrNumber} not found.`);
    }

    // Customer can only view their own orders
    if (user.role === 'CUSTOMER' && order.customerId !== user.id) {
      throw new NotFoundException(`Order ${idOrNumber} not found.`);
    }

    return order;
  }

  async findAll() {
    return this.prisma.order.findMany({
      include: {
        customer: {
          select: SAFE_CUSTOMER_SELECT,
        },
        items: {
          include: {
            product: {
              include: {
                images: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async updateStatus(id: string, status: string, adminEmail: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found.`);
    }

    const previousStatus = order.status;
    const targetStatus = status.toUpperCase();

    // Prevent duplicate processing
    if (previousStatus === targetStatus) {
      return order;
    }

    const lowStockItems: { sku: string; name: string; variantName: string | null; stock: number }[] = [];

    const isConfirming =
      (previousStatus === 'PENDING_PAYMENT' ||
        previousStatus === 'CANCELLED') &&
      (targetStatus === 'CONFIRMED' ||
        targetStatus === 'PROCESSING' ||
        targetStatus === 'DELIVERED');

    const isCancelling =
      (previousStatus === 'CONFIRMED' ||
        previousStatus === 'PROCESSING' ||
        previousStatus === 'DELIVERED') &&
      targetStatus === 'CANCELLED';

    const updatedOrder = await this.prisma.$transaction(async (tx) => {
      // Feature flag to control whether stock is deducted on confirmation. Set to true so inventory is updated when order confirms.
      const ENABLE_STOCK_DEDUCTION_ON_ORDER_CONFIRMATION = true;

      if (ENABLE_STOCK_DEDUCTION_ON_ORDER_CONFIRMATION && isConfirming) {
        for (const item of order.items) {
          // Find the inventory target
          const whereClause: Prisma.InventoryWhereInput = {};
          if (item.variantId) {
            whereClause.variantId = item.variantId;
          } else {
            whereClause.productId = item.productId;
          }

          const inventory = await tx.inventory.findFirst({
            where: whereClause,
          });

          if (!inventory) {
            throw new BadRequestException(
              `Inventory record not found for item ${item.name} (SKU: ${item.sku})`,
            );
          }

          // Atomic conditional decrement to prevent overselling below 0
          const updatedCount = await tx.inventory.updateMany({
            where: {
              id: inventory.id,
              currentStock: { gte: item.quantity },
            },
            data: {
              currentStock: { decrement: item.quantity },
            },
          });

          if (updatedCount.count === 0) {
            throw new BadRequestException(
              `Insufficient stock to confirm order. SKU ${item.sku} has insufficient units available for requested quantity ${item.quantity}.`,
            );
          }

          const updatedInventory = await tx.inventory.findUnique({
            where: { id: inventory.id },
          });
          const afterStock = updatedInventory?.currentStock ?? 0;
          const beforeStock = afterStock + item.quantity;

          if (afterStock < 5) {
            lowStockItems.push({
              sku: item.sku,
              name: item.name,
              variantName: item.variantName || null,
              stock: afterStock,
            });
          }

          // Log SALE transaction
          await tx.stockTransaction.create({
            data: {
              productId: item.productId,
              variantId: item.variantId,
              type: StockTransactionType.SALE,
              quantity: -item.quantity,
              beforeStock,
              afterStock,
              reason: `Sale checkout deduction (Order: ${order.orderNumber})`,
              changedBy: adminEmail,
              reference: order.id,
            },
          });
        }
      } else if (ENABLE_STOCK_DEDUCTION_ON_ORDER_CONFIRMATION && isCancelling) {
        // Refund inventory
        for (const item of order.items) {
          const whereClause: Prisma.InventoryWhereInput = {};
          if (item.variantId) {
            whereClause.variantId = item.variantId;
          } else {
            whereClause.productId = item.productId;
          }

          const inventory = await tx.inventory.findFirst({
            where: whereClause,
          });

          if (inventory) {
            const beforeStock = inventory.currentStock;
            const afterStock = beforeStock + item.quantity;

            await tx.inventory.update({
              where: { id: inventory.id },
              data: {
                currentStock: afterStock,
              },
            });

            // Log CUSTOMER_RETURN or stock correction transaction
            await tx.stockTransaction.create({
              data: {
                productId: item.productId,
                variantId: item.variantId,
                type: StockTransactionType.CUSTOMER_RETURN,
                quantity: item.quantity,
                beforeStock,
                afterStock,
                reason: `Order cancellation refund (Order: ${order.orderNumber})`,
                changedBy: adminEmail,
                reference: order.id,
              },
            });
          }
        }
      }

      // Update order status
      const updatedOrder = await tx.order.update({
        where: { id },
        data: {
          status: targetStatus,
          // Simulate payment completion if confirming
          ...(isConfirming ? { paymentStatus: 'PAID' } : {}),
          ...(targetStatus === 'CANCELLED' ? { paymentStatus: 'FAILED' } : {}),
        },
        include: {
          items: true,
        },
      });

      return updatedOrder;
    });

    // Send low-stock alert emails async after transaction commits successfully
    if (lowStockItems.length > 0) {
      for (const item of lowStockItems) {
        try {
          await this.emailService.sendLowStockAlert(
            item.sku,
            item.name,
            item.variantName,
            item.stock,
          );
        } catch (err) {
          console.error(`Failed to send low stock alert for SKU ${item.sku}:`, err);
        }
      }
    }

    // Non-blocking async Rootfin ERP sync when an order is confirmed
    if (isConfirming && this.rootfinService) {
      void this.rootfinService.syncOrderToRootfin(updatedOrder.id).catch((err) => {
        this.logger.error(`Rootfin sync error on order confirm ${updatedOrder.id}: ${err}`);
      });
    }

    return updatedOrder;
  }

  async markOrderAsPaid(
    orderId: string,
    paymentDetails: {
      paymentMethod: string;
      paymentProvider: string;
      phonepeTransactionId: string;
      merchantTransactionId: string;
      paymentReference?: string;
      paymentResponse: string;
      paymentCompletedAt: Date;
    },
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${orderId} not found.`);
    }

    if (order.paymentStatus === 'PAID') {
      return order; // Idempotent check
    }

    const lowStockItems: { sku: string; name: string; variantName: string | null; stock: number }[] = [];

    const updatedOrder = await this.prisma.$transaction(async (tx) => {
      // Re-fetch order in transaction to prevent race conditions
      const currentOrder = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true },
      });

      if (!currentOrder) {
        throw new NotFoundException(`Order with ID ${orderId} not found.`);
      }

      if (currentOrder.paymentStatus === 'PAID') {
        return currentOrder;
      }

      // Atomically claim the PAID transition first so concurrent callbacks cannot double-deduct stock
      const claimed = await tx.order.updateMany({
        where: {
          id: orderId,
          paymentStatus: { not: 'PAID' },
        },
        data: {
          status: 'CONFIRMED',
          paymentStatus: 'PAID',
          paymentMethod: paymentDetails.paymentMethod,
          paymentProvider: paymentDetails.paymentProvider,
          phonepeTransactionId: paymentDetails.phonepeTransactionId,
          merchantTransactionId: paymentDetails.merchantTransactionId,
          paymentReference: paymentDetails.paymentReference,
          paymentCompletedAt: paymentDetails.paymentCompletedAt,
          paymentResponse: paymentDetails.paymentResponse,
        },
      });

      if (claimed.count === 0) {
        return currentOrder;
      }

      // Deduct inventory atomically
      for (const item of currentOrder.items) {
        const whereClause: Prisma.InventoryWhereInput = {};
        if (item.variantId) {
          whereClause.variantId = item.variantId;
        } else {
          whereClause.productId = item.productId;
        }

        const inventory = await tx.inventory.findFirst({
          where: whereClause,
        });

        if (!inventory) {
          throw new BadRequestException(
            `Inventory record not found for item ${item.name} (SKU: ${item.sku})`,
          );
        }

        const decremented = await tx.inventory.updateMany({
          where: {
            id: inventory.id,
            currentStock: { gte: item.quantity },
          },
          data: {
            currentStock: { decrement: item.quantity },
          },
        });

        if (decremented.count === 0) {
          throw new BadRequestException(
            `Insufficient stock to confirm order. SKU ${item.sku} has insufficient units available for requested quantity ${item.quantity}.`,
          );
        }

        const updatedInventory = await tx.inventory.findUnique({
          where: { id: inventory.id },
        });
        const afterStock = updatedInventory?.currentStock ?? 0;
        const beforeStock = afterStock + item.quantity;

        if (afterStock < 5) {
          lowStockItems.push({
            sku: item.sku,
            name: item.name,
            variantName: item.variantName || null,
            stock: afterStock,
          });
        }

        // Log SALE transaction
        await tx.stockTransaction.create({
          data: {
            productId: item.productId,
            variantId: item.variantId,
            type: StockTransactionType.SALE,
            quantity: -item.quantity,
            beforeStock,
            afterStock,
            reason: `PhonePe checkout deduction (Order: ${currentOrder.orderNumber})`,
            changedBy: 'SYSTEM',
            reference: currentOrder.id,
          },
        });
      }

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: {
          items: true,
        },
      });
    });

    // Send notifications out-of-transaction (async/non-blocking)
    try {
      const customer = await this.prisma.user.findUnique({
        where: { id: order.customerId },
      });
      if (customer) {
        // Send order confirmation to customer
        await this.emailService.sendOrderConfirmation(updatedOrder, customer);
        // Send alert to administrator
        await this.emailService.sendAdminOrderNotification(updatedOrder, customer);
      }
    } catch (err) {
      console.error('Failed to dispatch order notification emails after payment:', err);
    }

    // Send low-stock alert emails async
    if (lowStockItems.length > 0) {
      for (const item of lowStockItems) {
        try {
          await this.emailService.sendLowStockAlert(
            item.sku,
            item.name,
            item.variantName,
            item.stock,
          );
        } catch (err) {
          console.error(`Failed to send low stock alert for SKU ${item.sku}:`, err);
        }
      }
    }

    // Non-blocking async Rootfin ERP sync (deducts stock + generates sales bill in Rootfin)
    if (this.rootfinService) {
      void this.rootfinService.syncOrderToRootfin(updatedOrder.id).catch((err) => {
        this.logger.error(`Rootfin sync error on paid order ${updatedOrder.id}: ${err}`);
      });
    }

    return updatedOrder;
  }

  async markOrderAsFailed(orderId: string, paymentResponse: string) {
    await this.prisma.order.updateMany({
      where: { id: orderId, paymentStatus: { not: 'PAID' } },
      data: {
        paymentStatus: 'FAILED',
        paymentResponse,
      },
    });
    return this.prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  }
}
