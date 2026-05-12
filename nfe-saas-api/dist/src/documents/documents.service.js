"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DocumentsService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const xml2js_1 = require("xml2js");
let DocumentsService = class DocumentsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async parseAndSaveXml(companyId, xmlString) {
        let parsedXml;
        try {
            parsedXml = await (0, xml2js_1.parseStringPromise)(xmlString, { explicitArray: false });
        }
        catch (error) {
            throw new common_1.BadRequestException('Arquivo XML inválido ou mal formatado.');
        }
        const nfeProc = parsedXml.nfeProc;
        if (!nfeProc)
            throw new common_1.BadRequestException('O XML enviado não possui a tag nfeProc.');
        const nfe = nfeProc.NFe?.infNFe;
        if (!nfe)
            throw new common_1.BadRequestException('Tag infNFe não encontrada no XML.');
        const accessKey = nfe.$.Id.replace('NFe', '');
        const model = nfe.ide?.mod || '55';
        const series = nfe.ide?.serie;
        const number = nfe.ide?.nNF;
        const issueDate = new Date(nfe.ide?.dhEmi);
        const issuerCnpj = nfe.emit?.CNPJ;
        const issuerName = nfe.emit?.xNome;
        const recipientCnpj = nfe.dest?.CNPJ || nfe.dest?.CPF;
        const recipientName = nfe.dest?.xNome;
        const totalValue = parseFloat(nfe.total?.ICMSTot?.vNF || '0');
        const protocol = nfeProc.protNFe?.infProt?.nProt;
        const sefazStatus = nfeProc.protNFe?.infProt?.cStat === '100' ? 'AUTHORIZED' : 'DENIED';
        try {
            return await this.prisma.fiscalDocument.create({
                data: {
                    companyId,
                    accessKey,
                    model,
                    series,
                    number,
                    issueDate,
                    issuerCnpj,
                    issuerName,
                    recipientCnpj,
                    recipientName,
                    totalValue,
                    protocol,
                    sefazStatus,
                    type: 'IN',
                    source: 'UPLOAD',
                }
            });
        }
        catch (e) {
            if (e.code === 'P2002')
                throw new common_1.ConflictException('Esta NF-e já foi enviada anteriormente.');
            throw e;
        }
    }
    async generateReturnInvoice(originalDocumentId, cfop, naturezaOperacao) {
        const original = await this.prisma.fiscalDocument.findUnique({
            where: { id: originalDocumentId }
        });
        if (!original) {
            throw new common_1.NotFoundException('Nota fiscal original não encontrada no banco.');
        }
        const generatedDoc = await this.prisma.fiscalDocument.create({
            data: {
                companyId: original.companyId,
                accessKey: '3526' + Date.now().toString() + 'DEVOLUCAO' + Math.floor(Math.random() * 1000),
                model: '55',
                series: '1',
                number: Math.floor(Math.random() * 100000).toString(),
                issueDate: new Date(),
                issuerCnpj: original.recipientCnpj,
                issuerName: original.recipientName,
                recipientCnpj: original.issuerCnpj,
                recipientName: original.issuerName,
                totalValue: original.totalValue,
                type: 'OUT',
                sefazStatus: 'AUTHORIZED',
                source: 'EMISSAO'
            }
        });
        const returnInvoice = await this.prisma.returnInvoice.create({
            data: {
                originalDocumentId: original.id,
                generatedDocumentId: generatedDoc.id,
                status: 'AUTHORIZED',
                reason: naturezaOperacao
            }
        });
        return { generatedDoc, returnInvoice };
    }
};
exports.DocumentsService = DocumentsService;
exports.DocumentsService = DocumentsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], DocumentsService);
//# sourceMappingURL=documents.service.js.map