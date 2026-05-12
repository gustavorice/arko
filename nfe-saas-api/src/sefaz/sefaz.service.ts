import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SefazService {
  private readonly logger = new Logger(SefazService.name);

  constructor(private prisma: PrismaService) {}

  async fetchInvoicesForTenant(companyId: string) {
    this.logger.log(`Iniciando busca de NF-e para o Company: ${companyId}`);

    const company = await this.prisma.company.findUnique({ where: { id: companyId }, include: { certificates: true } });
    if (!company || company.certificates.length === 0) {
      throw new Error('Empresa não possui certificado A1 configurado.');
    }

    return { 
      status: 'success', 
      message: 'Busca na SEFAZ simulada com sucesso (Aguardando lib do A1).' 
    };
  }
}
