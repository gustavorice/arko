import { BadRequestException, Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TenantsService } from './tenants.service';

@Controller('tenants')
@UseGuards(JwtAuthGuard)
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get()
  findCurrent(@CurrentUser() user: AuthUser) {
    return this.tenantsService.findById(user.companyId);
  }

  @Patch()
  updateCurrent(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      uf?: string;
      stateRegistration?: string;
      taxRegime?: string;
      defaultEnvironment?: string;
    },
  ) {
    if (
      body.defaultEnvironment &&
      !['HOMOLOGACAO', 'PRODUCAO'].includes(body.defaultEnvironment)
    ) {
      throw new BadRequestException('Ambiente invalido.');
    }

    return this.tenantsService.update(user.companyId, body);
  }
}
