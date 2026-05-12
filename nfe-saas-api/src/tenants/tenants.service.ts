import { Injectable, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class TenantsService {
  constructor(private prisma: PrismaService) {}

  async create(data: { cnpj: string; companyName: string }) {
    const existing = await this.prisma.company.findUnique({
      where: { cnpj: data.cnpj },
    });

    if (existing) {
      throw new ConflictException('Empresa com este CNPJ já está cadastrada.');
    }

    return this.prisma.company.create({
      data: {
        cnpj: data.cnpj,
        companyName: data.companyName,
      },
    });
  }

  async findAll() {
    return this.prisma.company.findMany();
  }
}
