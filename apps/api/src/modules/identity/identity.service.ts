import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ComplianceService } from '../compliance/compliance.service';

@Injectable()
export class IdentityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
  ) {}

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberProfile: { include: { membership: { include: { plan: true } }, employer: true } },
        clinicianProfile: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');
    await this.compliance.audit({
      actorId: userId,
      action: 'identity.me',
      resource: 'User',
      resourceId: userId,
      phi: true,
    });
    return user;
  }

  async updateMemberProfile(
    userId: string,
    data: {
      dateOfBirth?: string;
      gender?: string;
      bloodGroup?: string;
      chronicFlags?: string[];
      city?: string;
      taluka?: string;
      locality?: string;
    },
  ) {
    const profile = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!profile) throw new NotFoundException('Member profile not found');
    return this.prisma.memberProfile.update({
      where: { id: profile.id },
      data: {
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
        gender: data.gender,
        bloodGroup: data.bloodGroup,
        chronicFlags: data.chronicFlags,
        city: data.city,
        taluka: data.taluka,
        locality: data.locality,
      },
    });
  }

  async familySeats(membershipId: string) {
    return this.prisma.memberProfile.findMany({
      where: { membershipId },
      include: { user: true },
    });
  }
}
