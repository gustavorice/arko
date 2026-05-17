import { BadRequestException, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SefazService } from './sefaz.service';

@Controller('companies/:companyId/dfe')
@UseGuards(JwtAuthGuard)
export class SefazController {
  constructor(private readonly sefazService: SefazService) {}

  @Post('sync')
  syncDFe(@Param('companyId') companyId: string, @CurrentUser() user: AuthUser) {
    if (!companyId) throw new BadRequestException('companyId e obrigatorio.');
    if (user.companyId !== companyId) throw new BadRequestException('Acesso negado para esta empresa.');
    return this.sefazService.fetchInvoicesForTenant(companyId);
  }
}
