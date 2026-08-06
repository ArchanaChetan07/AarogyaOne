import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class EmployerService {
  constructor(private readonly prisma: PrismaService) {}

  async assertEmployerAccess(actor: { sub: string; role: string }, employerId: string) {
    if (actor.role === Role.OPS_ADMIN || actor.role === Role.SUPER_ADMIN) {
      return;
    }
    const user = await this.prisma.user.findUnique({ where: { id: actor.sub } });
    if (!user?.employerId || user.employerId !== employerId) {
      throw new ForbiddenException('Not authorized for this employer');
    }
  }

  create(input: {
    name: string;
    gstin?: string;
    city?: string;
    pePmInr?: number;
    ssoEnabled?: boolean;
    ssoIssuer?: string;
    ssoClientId?: string;
  }) {
    return this.prisma.employer.create({
      data: {
        name: input.name,
        gstin: input.gstin,
        city: input.city ?? 'Bengaluru',
        pePmInr: input.pePmInr ?? 400,
        contractStart: new Date(),
        ssoEnabled: input.ssoEnabled ?? false,
        ssoIssuer: input.ssoIssuer,
        ssoClientId: input.ssoClientId,
      },
    });
  }

  async list(actor?: { sub: string; role: string }) {
    if (actor?.role === Role.EMPLOYER_ADMIN) {
      const user = await this.prisma.user.findUnique({
        where: { id: actor.sub },
      });
      if (user?.employerId) {
        return this.prisma.employer.findMany({
          where: { id: user.employerId },
          orderBy: { name: 'asc' },
        });
      }
    }
    return this.prisma.employer.findMany({ orderBy: { name: 'asc' } });
  }

  async get(employerId: string) {
    const employer = await this.prisma.employer.findUnique({
      where: { id: employerId },
      include: {
        _count: {
          select: { rosterRows: true, invoices: true, members: true },
        },
      },
    });
    if (!employer) throw new NotFoundException('Employer not found');
    return employer;
  }

  listRoster(employerId: string) {
    return this.prisma.employerRosterRow.findMany({
      where: { employerId },
      orderBy: { employeeId: 'asc' },
    });
  }

  listInvoices(employerId: string) {
    return this.prisma.employerInvoice.findMany({
      where: { employerId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async setRosterEligible(
    employerId: string,
    rowId: string,
    eligible: boolean,
  ) {
    const row = await this.prisma.employerRosterRow.findFirst({
      where: { id: rowId, employerId },
    });
    if (!row) throw new NotFoundException('Roster row not found');
    return this.prisma.employerRosterRow.update({
      where: { id: rowId },
      data: { eligible },
    });
  }

  async importRoster(
    employerId: string,
    rows: { employeeId: string; name: string; phone: string; email?: string }[],
  ) {
    const employer = await this.prisma.employer.findUnique({
      where: { id: employerId },
    });
    if (!employer) throw new NotFoundException('Employer not found');

    const results = [];
    for (const row of rows) {
      const upserted = await this.prisma.employerRosterRow.upsert({
        where: {
          employerId_employeeId: {
            employerId,
            employeeId: row.employeeId,
          },
        },
        create: { employerId, ...row, eligible: true },
        update: {
          name: row.name,
          phone: row.phone,
          email: row.email,
          eligible: true,
        },
      });

      // Link existing members by phone
      const user = await this.prisma.user.findUnique({
        where: { phone: row.phone },
      });
      if (user) {
        await this.prisma.memberProfile.updateMany({
          where: { userId: user.id },
          data: { employerId },
        });
        if (user.role === Role.MEMBER) {
          await this.prisma.user.update({
            where: { id: user.id },
            data: { employerId },
          });
        }
      }

      results.push(upserted);
    }
    return { imported: results.length, rows: results };
  }

  async checkEligibility(
    actor: { sub: string; role: string },
    phone: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: actor.sub } });
    const scopedEmployerId =
      actor.role === Role.OPS_ADMIN || actor.role === Role.SUPER_ADMIN
        ? undefined
        : user?.employerId;
    if (
      actor.role === Role.EMPLOYER_ADMIN &&
      !scopedEmployerId
    ) {
      throw new ForbiddenException('No employer linked to this account');
    }

    const row = await this.prisma.employerRosterRow.findFirst({
      where: {
        phone,
        eligible: true,
        ...(scopedEmployerId ? { employerId: scopedEmployerId } : {}),
      },
      include: { employer: { select: { id: true, name: true, city: true } } },
    });
    return {
      eligible: Boolean(row),
      employer: row?.employer
        ? { id: row.employer.id, name: row.employer.name, city: row.employer.city }
        : null,
      roster: row
        ? {
            id: row.id,
            employeeId: row.employeeId,
            name: row.name,
            eligible: row.eligible,
          }
        : null,
    };
  }

  async issueInvoice(employerId: string, periodStart: string, periodEnd: string) {
    const employer = await this.prisma.employer.findUnique({
      where: { id: employerId },
      include: { rosterRows: { where: { eligible: true } } },
    });
    if (!employer) throw new NotFoundException('Employer not found');
    const seatCount = employer.rosterRows.length;
    const amountInr = seatCount * employer.pePmInr;
    return this.prisma.employerInvoice.create({
      data: {
        employerId,
        periodStart: new Date(periodStart),
        periodEnd: new Date(periodEnd),
        seatCount,
        amountInr,
        status: 'ISSUED',
      },
    });
  }

  async utilizationReport(employerId: string) {
    const members = await this.prisma.memberProfile.findMany({
      where: { employerId },
      select: { id: true },
    });
    const ids = members.map((m) => m.id);
    const events = await this.prisma.utilizationEvent.findMany({
      where: { memberId: { in: ids } },
      orderBy: { createdAt: 'desc' },
    });
    const totalCost = events.reduce((s, e) => s + e.costInr, 0);
    const byKind: Record<string, number> = {};
    for (const e of events) {
      byKind[e.kind] = (byKind[e.kind] ?? 0) + 1;
    }
    return {
      employerId,
      memberCount: ids.length,
      eventCount: events.length,
      totalCostInr: totalCost,
      byKind,
      events: events.slice(0, 100),
    };
  }

  enableSso(
    employerId: string,
    input: { ssoIssuer: string; ssoClientId: string },
  ) {
    return this.prisma.employer.update({
      where: { id: employerId },
      data: {
        ssoEnabled: true,
        ssoIssuer: input.ssoIssuer,
        ssoClientId: input.ssoClientId,
      },
    });
  }
}
