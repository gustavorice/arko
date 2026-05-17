import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DocumentsService } from './documents.service';

@Controller('documents')
@UseGuards(JwtAuthGuard)
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Post('upload-xml')
  @UseInterceptors(FileInterceptor('file'))
  async uploadXml(
    @UploadedFile() file: Express.Multer.File,
    @Body('companyId') companyId: string,
    @CurrentUser() user: AuthUser,
  ) {
    if (!file) throw new BadRequestException('Nenhum arquivo XML foi enviado.');
    const scopedCompanyId = companyId || user.companyId;
    this.assertCompanyAccess(user, scopedCompanyId);

    const xmlString = file.buffer.toString('utf-8');
    const document = await this.documentsService.parseAndSaveXml(scopedCompanyId, xmlString);

    return { message: 'XML processado e salvo com sucesso.', document };
  }

  @Get()
  findByCompany(@Query('companyId') companyId: string, @CurrentUser() user: AuthUser) {
    const scopedCompanyId = companyId || user.companyId;
    this.assertCompanyAccess(user, scopedCompanyId);
    return this.documentsService.findByCompany(scopedCompanyId);
  }

  @Get(':id/xml')
  getXml(@Param('id') documentId: string, @CurrentUser() user: AuthUser) {
    return this.documentsService.getXml(documentId, user.companyId);
  }

  @Post(':id/return-invoice')
  async generateReturnInvoice(
    @Param('id') originalDocumentId: string,
    @Body('cfop') cfop: string,
    @Body('naturezaOperacao') naturezaOperacao: string,
    @CurrentUser() user: AuthUser,
  ) {
    if (!cfop || !naturezaOperacao) {
      throw new BadRequestException('CFOP e natureza da operacao sao obrigatorios.');
    }

    const returnInvoice = await this.documentsService.generateReturnInvoice(
      originalDocumentId,
      user.companyId,
      cfop,
      naturezaOperacao,
    );

    return {
      message:
        'XML de NF-e de devolucao gerado. Ainda falta assinar e transmitir para a SEFAZ.',
      returnInvoice,
    };
  }

  private assertCompanyAccess(user: AuthUser, companyId: string) {
    if (!companyId) throw new BadRequestException('companyId e obrigatorio.');
    if (user.companyId !== companyId) throw new BadRequestException('Acesso negado para esta empresa.');
  }
}
