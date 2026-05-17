import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class TenantsService {
  constructor(private prisma: PrismaService) {}

  async findById(id: string) {
    const company = await this.prisma.company.findUnique({
      where: { id },
      include: {
        certificates: {
          where: { status: 'ACTIVE' },
          select: {
            id: true,
            type: true,
            validUntil: true,
            subjectCnpj: true,
            status: true,
            lastValidatedAt: true,
          },
        },
        syncStates: true,
      },
    });

    if (!company) throw new NotFoundException('Empresa nao encontrada.');
    return company;
  }

  async update(
    id: string,
    data: {
      uf?: string;
      stateRegistration?: string;
      taxRegime?: string;
      defaultEnvironment?: string;
    },
  ) {
    await this.findById(id);

    return this.prisma.company.update({
      where: { id },
      data: {
        uf: data.uf?.toUpperCase(),
        stateRegistration: data.stateRegistration,
        taxRegime: data.taxRegime,
        defaultEnvironment: data.defaultEnvironment,
      },
    });
  }
}
