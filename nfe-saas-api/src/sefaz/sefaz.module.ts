import { Module } from '@nestjs/common';
import { SefazService } from './sefaz.service';
import { PrismaModule } from '../prisma/prisma.module';
import { CertificatesModule } from '../certificates/certificates.module';
import { SefazController } from './sefaz.controller';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [PrismaModule, CertificatesModule, AuthModule],
  controllers: [SefazController],
  providers: [SefazService],
})
export class SefazModule {}
