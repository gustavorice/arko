import { Controller, Post, UseInterceptors, UploadedFile, Body, BadRequestException, Param } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DocumentsService } from './documents.service';

@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Post('upload-xml')
  @UseInterceptors(FileInterceptor('file'))
  async uploadXml(
    @UploadedFile() file: Express.Multer.File,
    @Body('companyId') companyId: string,
  ) {
    if (!file) throw new BadRequestException('Nenhum arquivo XML foi enviado.');
    if (!companyId) throw new BadRequestException('companyId é obrigatório.');

    const xmlString = file.buffer.toString('utf-8');
    const document = await this.documentsService.parseAndSaveXml(companyId, xmlString);
    
    return { message: 'XML processado e salvo com sucesso!', document };
  }

  @Post(':id/return-invoice')
  async generateReturnInvoice(
    @Param('id') originalDocumentId: string,
    @Body('cfop') cfop: string,
    @Body('naturezaOperacao') naturezaOperacao: string
  ) {
    if (!cfop || !naturezaOperacao) {
      throw new BadRequestException('CFOP e Natureza da Operação são obrigatórios.');
    }
    
    const returnInvoice = await this.documentsService.generateReturnInvoice(
      originalDocumentId, 
      cfop, 
      naturezaOperacao
    );

    return {
      message: 'NF-e de Devolução emitida com sucesso (Simulação).',
      returnInvoice
    };
  }
}
