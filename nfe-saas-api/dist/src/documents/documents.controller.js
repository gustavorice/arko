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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DocumentsController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const documents_service_1 = require("./documents.service");
let DocumentsController = class DocumentsController {
    documentsService;
    constructor(documentsService) {
        this.documentsService = documentsService;
    }
    async uploadXml(file, companyId) {
        if (!file)
            throw new common_1.BadRequestException('Nenhum arquivo XML foi enviado.');
        if (!companyId)
            throw new common_1.BadRequestException('companyId é obrigatório.');
        const xmlString = file.buffer.toString('utf-8');
        const document = await this.documentsService.parseAndSaveXml(companyId, xmlString);
        return { message: 'XML processado e salvo com sucesso!', document };
    }
    async generateReturnInvoice(originalDocumentId, cfop, naturezaOperacao) {
        if (!cfop || !naturezaOperacao) {
            throw new common_1.BadRequestException('CFOP e Natureza da Operação são obrigatórios.');
        }
        const returnInvoice = await this.documentsService.generateReturnInvoice(originalDocumentId, cfop, naturezaOperacao);
        return {
            message: 'NF-e de Devolução emitida com sucesso (Simulação).',
            returnInvoice
        };
    }
};
exports.DocumentsController = DocumentsController;
__decorate([
    (0, common_1.Post)('upload-xml'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file')),
    __param(0, (0, common_1.UploadedFile)()),
    __param(1, (0, common_1.Body)('companyId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], DocumentsController.prototype, "uploadXml", null);
__decorate([
    (0, common_1.Post)(':id/return-invoice'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('cfop')),
    __param(2, (0, common_1.Body)('naturezaOperacao')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], DocumentsController.prototype, "generateReturnInvoice", null);
exports.DocumentsController = DocumentsController = __decorate([
    (0, common_1.Controller)('documents'),
    __metadata("design:paramtypes", [documents_service_1.DocumentsService])
], DocumentsController);
//# sourceMappingURL=documents.controller.js.map