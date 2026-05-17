import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import forge from 'node-forge';
import { PrismaService } from '../prisma/prisma.service';

type CertificateMetadata = {
  validFrom: Date;
  validUntil: Date;
  issuer: string;
  serialNumber: string;
  subjectCnpj?: string;
};

@Injectable()
export class CertificatesService {
  constructor(private prisma: PrismaService) {}

  async upsertA1Certificate(companyId: string, pfx: Buffer, password: string) {
    if (!pfx?.length) throw new BadRequestException('Arquivo .pfx/.p12 obrigatorio.');
    if (!password) throw new BadRequestException('Senha do certificado obrigatoria.');

    const company = await this.prisma.company.findUnique({ where: { id: companyId } });
    if (!company) throw new NotFoundException('Empresa nao encontrada.');

    const metadata = this.readPfxMetadata(pfx, password);
    const companyCnpj = this.onlyDigits(company.cnpj);
    const subjectCnpj = this.onlyDigits(metadata.subjectCnpj || '');

    if (metadata.validUntil < new Date()) {
      throw new BadRequestException('Certificado expirado.');
    }

    if (subjectCnpj && subjectCnpj !== companyCnpj) {
      throw new BadRequestException('O CNPJ do certificado nao corresponde ao CNPJ da empresa.');
    }

    await this.prisma.digitalCertificate.updateMany({
      where: { companyId, status: 'ACTIVE' },
      data: { status: 'REVOKED' },
    });

    const certificate = await this.prisma.digitalCertificate.create({
      data: {
        companyId,
        type: 'A1',
        encryptedPfx: this.encryptBuffer(pfx),
        encryptedPassword: this.encryptString(password),
        validFrom: metadata.validFrom,
        validUntil: metadata.validUntil,
        subjectCnpj: metadata.subjectCnpj,
        issuer: metadata.issuer,
        serialNumber: metadata.serialNumber,
        status: 'ACTIVE',
        lastValidatedAt: new Date(),
      },
      select: this.safeSelect(),
    });

    return certificate;
  }

  async getActiveCertificate(companyId: string) {
    const certificate = await this.prisma.digitalCertificate.findFirst({
      where: { companyId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
      select: this.safeSelect(),
    });

    if (!certificate) throw new NotFoundException('Empresa nao possui certificado A1 ativo.');
    return certificate;
  }

  async getActiveCertificateMaterial(companyId: string) {
    const certificate = await this.prisma.digitalCertificate.findFirst({
      where: { companyId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    });

    if (!certificate?.encryptedPfx) {
      throw new NotFoundException('Empresa nao possui certificado A1 ativo.');
    }

    return {
      pfx: this.decryptBuffer(Buffer.from(certificate.encryptedPfx)),
      password: this.decryptString(certificate.encryptedPassword),
      validUntil: certificate.validUntil,
    };
  }

  async removeActiveCertificate(companyId: string) {
    const result = await this.prisma.digitalCertificate.updateMany({
      where: { companyId, status: 'ACTIVE' },
      data: { status: 'REVOKED' },
    });

    return { removed: result.count };
  }

  private readPfxMetadata(pfx: Buffer, password: string): CertificateMetadata {
    try {
      const der = forge.util.createBuffer(pfx.toString('binary'));
      const asn1 = forge.asn1.fromDer(der);
      const pkcs12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, password);
      const certBags = pkcs12.getBags({ bagType: forge.pki.oids.certBag })[
        forge.pki.oids.certBag
      ];
      const certificate = certBags?.[0]?.cert;

      if (!certificate) {
        throw new Error('Certificado nao encontrado no arquivo PFX.');
      }

      const subjectText = this.attributesToText(certificate.subject.attributes);
      const issuerText = this.attributesToText(certificate.issuer.attributes);
      const subjectCnpj = this.extractCnpj(subjectText);

      return {
        validFrom: certificate.validity.notBefore,
        validUntil: certificate.validity.notAfter,
        issuer: issuerText,
        serialNumber: certificate.serialNumber,
        subjectCnpj,
      };
    } catch {
      throw new BadRequestException('Certificado A1 invalido ou senha incorreta.');
    }
  }

  private encryptBuffer(value: Buffer) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey(), iv);
    const encrypted = Buffer.concat([cipher.update(value), cipher.final()]);
    const tag = cipher.getAuthTag();

    return Buffer.concat([iv, tag, encrypted]);
  }

  private encryptString(value: string) {
    return this.encryptBuffer(Buffer.from(value, 'utf8')).toString('base64');
  }

  private decryptBuffer(payload: Buffer) {
    const iv = payload.subarray(0, 12);
    const tag = payload.subarray(12, 28);
    const encrypted = payload.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey(), iv);
    decipher.setAuthTag(tag);

    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  }

  private decryptString(value: string) {
    return this.decryptBuffer(Buffer.from(value, 'base64')).toString('utf8');
  }

  private encryptionKey() {
    const secret = process.env.ENCRYPTION_KEY || 'dev-only-change-this-encryption-key';
    return createHash('sha256').update(secret).digest();
  }

  private attributesToText(attributes: forge.pki.CertificateField[]) {
    return attributes.map((attr) => `${attr.shortName || attr.name}=${attr.value}`).join(', ');
  }

  private extractCnpj(value: string) {
    const match = this.onlyDigits(value).match(/\d{14}/);
    return match?.[0];
  }

  private onlyDigits(value: string) {
    return value.replace(/\D/g, '');
  }

  private safeSelect() {
    return {
      id: true,
      companyId: true,
      type: true,
      validFrom: true,
      validUntil: true,
      subjectCnpj: true,
      issuer: true,
      serialNumber: true,
      status: true,
      lastValidatedAt: true,
      createdAt: true,
      updatedAt: true,
    };
  }
}
