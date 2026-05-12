import { PrismaService } from '../prisma/prisma.service';
export declare class DocumentsService {
    private prisma;
    constructor(prisma: PrismaService);
    parseAndSaveXml(companyId: string, xmlString: string): Promise<any>;
    generateReturnInvoice(originalDocumentId: string, cfop: string, naturezaOperacao: string): Promise<{
        generatedDoc: any;
        returnInvoice: any;
    }>;
}
