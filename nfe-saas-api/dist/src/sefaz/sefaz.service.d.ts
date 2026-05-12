import { PrismaService } from '../prisma/prisma.service';
export declare class SefazService {
    private prisma;
    private readonly logger;
    constructor(prisma: PrismaService);
    fetchInvoicesForTenant(companyId: string): Promise<{
        status: string;
        message: string;
    }>;
}
