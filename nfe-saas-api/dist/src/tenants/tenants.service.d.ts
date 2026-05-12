import { PrismaService } from '../prisma/prisma.service';
export declare class TenantsService {
    private prisma;
    constructor(prisma: PrismaService);
    create(data: {
        cnpj: string;
        companyName: string;
    }): Promise<any>;
    findAll(): Promise<any>;
}
