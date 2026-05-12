import { DocumentsService } from './documents.service';
export declare class DocumentsController {
    private readonly documentsService;
    constructor(documentsService: DocumentsService);
    uploadXml(file: Express.Multer.File, companyId: string): Promise<{
        message: string;
        document: any;
    }>;
    generateReturnInvoice(originalDocumentId: string, cfop: string, naturezaOperacao: string): Promise<{
        message: string;
        returnInvoice: {
            generatedDoc: any;
            returnInvoice: any;
        };
    }>;
}
