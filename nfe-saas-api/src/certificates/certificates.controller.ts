import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CertificatesService } from './certificates.service';

@Controller('companies/:companyId/certificate')
@UseGuards(JwtAuthGuard)
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async uploadCertificate(
    @Param('companyId') companyId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('password') password: string,
    @CurrentUser() user: AuthUser,
  ) {
    if (!file) throw new BadRequestException('Nenhum certificado foi enviado.');
    this.assertCompanyAccess(user, companyId);

    const certificate = await this.certificatesService.upsertA1Certificate(
      companyId,
      file.buffer,
      password,
    );

    return {
      message: 'Certificado A1 validado e armazenado com seguranca.',
      certificate,
    };
  }

  @Get()
  getCertificate(@Param('companyId') companyId: string, @CurrentUser() user: AuthUser) {
    this.assertCompanyAccess(user, companyId);
    return this.certificatesService.getActiveCertificate(companyId);
  }

  @Delete()
  removeCertificate(@Param('companyId') companyId: string, @CurrentUser() user: AuthUser) {
    this.assertCompanyAccess(user, companyId);
    return this.certificatesService.removeActiveCertificate(companyId);
  }

  private assertCompanyAccess(user: AuthUser, companyId: string) {
    if (user.companyId !== companyId) throw new BadRequestException('Acesso negado para esta empresa.');
  }
}
