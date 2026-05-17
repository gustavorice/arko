import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { TenantsModule } from './tenants/tenants.module';
import { SefazModule } from './sefaz/sefaz.module';
import { DocumentsModule } from './documents/documents.module';
import { CertificatesModule } from './certificates/certificates.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [PrismaModule, AuthModule, TenantsModule, SefazModule, DocumentsModule, CertificatesModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
