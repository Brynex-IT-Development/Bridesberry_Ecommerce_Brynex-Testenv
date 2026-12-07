import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '../generated/prisma/client.js';
import {
  formatFullName,
  getOnlineCutoffDate,
} from '../common/utils/format.util';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const fifteenMinsAgo = getOnlineCutoffDate();
    const now = new Date();

    const customers = await this.prisma.user.findMany({
      where: {
        role: UserRole.CUSTOMER,
      },
      include: {
        sessions: {
          where: {
            expiresAt: { gt: now },
          },
          orderBy: {
            lastActiveAt: 'desc',
          },
          take: 5,
        },
        orders: {
          where: {
            status: {
              in: ['CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED'],
            },
          },
          select: {
            total: true,
          },
        },
        _count: {
          select: {
            orders: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return customers.map((c) => {
      // Calculate total spend
      const totalSpend = c.orders.reduce(
        (sum, order) => sum + Number(order.total),
        0,
      );

      const latestSession = c.sessions[0];
      const isOnline = latestSession
        ? latestSession.lastActiveAt >= fifteenMinsAgo
        : false;

      return {
        id: c.id,
        email: c.email,
        firstName: c.firstName,
        lastName: c.lastName,
        status: c.status,
        createdAt: c.createdAt,
        joinedDate: c.createdAt,
        orderCount: c._count.orders,
        totalSpend,
        isOnline,
        lastActiveAt: latestSession?.lastActiveAt || null,
        activeSessionsCount: c.sessions.length,
        currentDevice: latestSession?.userAgent || null,
        currentIp: latestSession?.ipAddress || null,
      };
    });
  }

  async findOne(id: string) {
    const customer = await this.prisma.user.findFirst({
      where: {
        id,
        role: UserRole.CUSTOMER,
      },
      include: {
        orders: {
          orderBy: { createdAt: 'desc' },
        },
        addresses: true,
        sessions: {
          where: {
            expiresAt: { gt: new Date() },
          },
          orderBy: {
            lastActiveAt: 'desc',
          },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException(`Customer with ID ${id} not found.`);
    }

    // Calculate total spend
    const activeOrders = customer.orders.filter((o) =>
      ['CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED'].includes(
        o.status,
      ),
    );
    const totalSpend = activeOrders.reduce(
      (sum, order) => sum + Number(order.total),
      0,
    );

    const fifteenMinsAgo = getOnlineCutoffDate();
    const latestSession = customer.sessions[0];
    const isOnline = latestSession
      ? latestSession.lastActiveAt >= fifteenMinsAgo
      : false;

    return {
      id: customer.id,
      email: customer.email,
      firstName: customer.firstName,
      lastName: customer.lastName,
      status: customer.status,
      createdAt: customer.createdAt,
      joinedDate: customer.createdAt,
      orderCount: customer.orders.length,
      totalSpend,
      isOnline,
      lastActiveAt: latestSession?.lastActiveAt || null,
      orders: customer.orders,
      addresses: customer.addresses,
      sessions: customer.sessions.map((s) => ({
        id: s.id,
        userAgent: s.userAgent,
        ipAddress: s.ipAddress,
        lastActiveAt: s.lastActiveAt,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        isOnline: s.lastActiveAt >= fifteenMinsAgo,
      })),
    };
  }

  async getActiveSessions() {
    const now = new Date();
    const fifteenMinsAgo = getOnlineCutoffDate();

    const sessions = await this.prisma.refreshSession.findMany({
      where: {
        expiresAt: { gt: now },
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            role: true,
            status: true,
            _count: {
              select: { orders: true },
            },
          },
        },
      },
      orderBy: {
        lastActiveAt: 'desc',
      },
    });

    return sessions.map((s) => ({
      id: s.id,
      userId: s.userId,
      user: {
        id: s.user.id,
        email: s.user.email,
        name: formatFullName(s.user.firstName, s.user.lastName, s.user.email),
        role: s.user.role,
        status: s.user.status,
        orderCount: s.user._count.orders,
      },
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      lastActiveAt: s.lastActiveAt,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      isOnline: s.lastActiveAt >= fifteenMinsAgo,
    }));
  }

  async revokeSession(sessionId: string) {
    await this.prisma.refreshSession.delete({
      where: { id: sessionId },
    });
    return { success: true, message: 'Session revoked successfully.' };
  }

  async revokeAllUserSessions(userId: string) {
    await this.prisma.refreshSession.deleteMany({
      where: { userId },
    });
    return { success: true, message: 'All user sessions revoked successfully.' };
  }
}
