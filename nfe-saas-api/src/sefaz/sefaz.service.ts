import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { gunzipSync } from 'zlib';
import { parseStringPromise } from 'xml2js';
import { CertificatesService } from '../certificates/certificates.service';
import { PrismaService } from '../prisma/prisma.service';

type DistDFeDocument = {
  nsu?: string;
  schema?: string;
  xml: string;
  parsed: any;
};

@Injectable()
export class SefazService {
  private readonly logger = new Logger(SefazService.name);

  constructor(
    private prisma: PrismaService,
    private certificatesService: CertificatesService,
  ) {}

  async fetchInvoicesForTenant(companyId: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      include: { syncStates: true },
    });
    if (!company) throw new NotFoundException('Empresa nao encontrada.');
    if (!company.uf) throw new BadRequestException('UF da empresa e obrigatoria para consulta DF-e.');
    if (company.defaultEnvironment !== 'PRODUCAO') {
      throw new BadRequestException(
        'Consulta DF-e de documentos reais exige ambiente PRODUCAO. Homologacao nao retorna notas reais do CNPJ.',
      );
    }

    const material = await this.certificatesService.getActiveCertificateMaterial(companyId);
    const syncState =
      company.syncStates[0] ||
      (await this.prisma.dFeSyncState.create({
        data: { companyId, status: 'IDLE' },
      }));

    await this.prisma.dFeSyncState.update({
      where: { companyId },
      data: { status: 'SYNCING', error: null },
    });

    try {
      const { Tools } = await import('node-sped-nfe');
      const tools = new Tools(
        {
          mod: '55',
          xmllint: 'xmllint',
          UF: company.uf,
          tpAmb: 1,
          CSC: '',
          CSCid: '',
          versao: '4.00',
          timeout: 60,
          openssl: null,
          CPF: '',
          CNPJ: this.onlyDigits(company.cnpj),
        },
        {
          pfx: material.pfx as unknown as string,
          senha: material.password,
        },
      );

      const rawXml = await tools.sefazDistDFe({ ultNSU: syncState.lastNsu || '0' });
      const parsedResponse = await parseStringPromise(rawXml, { explicitArray: false });
      const ret = this.extractDistReturn(parsedResponse);
      const documents = this.extractDocuments(ret);
      const saved: unknown[] = [];

      for (const document of documents) {
        saved.push(await this.saveDistributedDocument(companyId, company.cnpj, document));
      }

      await this.prisma.dFeSyncState.update({
        where: { companyId },
        data: {
          lastNsu: ret.ultNSU || syncState.lastNsu,
          ultNsu: ret.ultNSU || syncState.ultNsu,
          maxNsu: ret.maxNSU || syncState.maxNsu,
          lastSyncAt: new Date(),
          status: 'IDLE',
          error: null,
        },
      });

      return {
        status: ret.cStat,
        reason: ret.xMotivo,
        ultNSU: ret.ultNSU,
        maxNSU: ret.maxNSU,
        documentsFound: documents.length,
        documentsSaved: saved.filter(Boolean).length,
        rawXml,
      };
    } catch (error: any) {
      const message = this.formatError(error);
      this.logger.error(`Erro ao consultar NFeDistribuicaoDFe: ${message}`);

      await this.prisma.dFeSyncState.update({
        where: { companyId },
        data: {
          status: 'ERROR',
          error: message,
          lastSyncAt: new Date(),
        },
      });

      throw new BadRequestException(message);
    }
  }

  private extractDistReturn(parsedResponse: any) {
    const body = parsedResponse['soap:Envelope']?.['soap:Body'] || parsedResponse.Envelope?.Body || parsedResponse;
    const result =
      body.nfeDistDFeInteresseResponse?.nfeDistDFeInteresseResult ||
      body.nfeDistDFeInteresseResult ||
      body.retDistDFeInt ||
      parsedResponse.retDistDFeInt;
    const ret = result?.retDistDFeInt || result;

    if (!ret) throw new BadRequestException('Resposta DF-e sem retDistDFeInt.');
    return ret;
  }

  private extractDocuments(ret: any): DistDFeDocument[] {
    const docZip = ret.loteDistDFeInt?.docZip;
    if (!docZip) return [];

    const docs = Array.isArray(docZip) ? docZip : [docZip];
    return docs.map((doc) => {
      const base64 = typeof doc === 'string' ? doc : doc._;
      const xml = gunzipSync(Buffer.from(base64, 'base64')).toString('utf8');

      return {
        nsu: doc.$?.NSU,
        schema: doc.$?.schema,
        xml,
        parsed: null,
      };
    });
  }

  private async saveDistributedDocument(companyId: string, companyCnpj: string, document: DistDFeDocument) {
    document.parsed = await parseStringPromise(document.xml, { explicitArray: false });

    if (document.parsed.resNFe) {
      return this.saveSummary(companyId, companyCnpj, document);
    }

    if (document.parsed.procNFe || document.parsed.nfeProc) {
      return this.saveFullNFe(companyId, companyCnpj, document);
    }

    return null;
  }

  private saveSummary(companyId: string, companyCnpj: string, document: DistDFeDocument) {
    const res = document.parsed.resNFe;
    const accessKey = res.chNFe;
    if (!accessKey) return null;

    return this.prisma.fiscalDocument.upsert({
      where: { accessKey },
      create: {
        companyId,
        accessKey,
        model: accessKey.substring(20, 22) || '55',
        issuerCnpj: res.CNPJ || res.CPF,
        issuerName: res.xNome,
        recipientCnpj: this.onlyDigits(companyCnpj),
        totalValue: this.toFloat(res.vNF),
        issueDate: res.dhEmi ? new Date(res.dhEmi) : null,
        type: 'IN',
        sefazStatus: this.mapSitNFe(res.cSitNFe),
        protocol: res.nProt,
        nsu: document.nsu,
        source: 'DFE',
        xmlContent: document.xml,
      },
      update: {
        issuerCnpj: res.CNPJ || res.CPF,
        issuerName: res.xNome,
        totalValue: this.toFloat(res.vNF),
        issueDate: res.dhEmi ? new Date(res.dhEmi) : null,
        sefazStatus: this.mapSitNFe(res.cSitNFe),
        protocol: res.nProt,
        nsu: document.nsu,
        source: 'DFE',
        xmlContent: document.xml,
      },
    });
  }

  private saveFullNFe(companyId: string, companyCnpj: string, document: DistDFeDocument) {
    const proc = document.parsed.procNFe || document.parsed.nfeProc;
    const infNFe = proc.NFe?.infNFe;
    if (!infNFe) return null;

    const accessKey = String(infNFe.$?.Id || '').replace('NFe', '');
    if (!/^\d{44}$/.test(accessKey)) return null;

    const issuerCnpj = infNFe.emit?.CNPJ || infNFe.emit?.CPF;
    const recipientCnpj = infNFe.dest?.CNPJ || infNFe.dest?.CPF;
    const companyDigits = this.onlyDigits(companyCnpj);

    return this.prisma.fiscalDocument.upsert({
      where: { accessKey },
      create: {
        companyId,
        accessKey,
        model: infNFe.ide?.mod || '55',
        series: infNFe.ide?.serie,
        number: infNFe.ide?.nNF,
        issuerCnpj,
        issuerName: infNFe.emit?.xNome,
        recipientCnpj,
        recipientName: infNFe.dest?.xNome,
        totalValue: this.toFloat(infNFe.total?.ICMSTot?.vNF),
        issueDate: infNFe.ide?.dhEmi ? new Date(infNFe.ide.dhEmi) : null,
        type: this.onlyDigits(issuerCnpj || '') === companyDigits ? 'OUT' : 'IN',
        sefazStatus: proc.protNFe?.infProt?.cStat === '100' ? 'AUTHORIZED' : 'DENIED',
        protocol: proc.protNFe?.infProt?.nProt,
        nsu: document.nsu,
        source: 'DFE',
        xmlContent: document.xml,
      },
      update: {
        series: infNFe.ide?.serie,
        number: infNFe.ide?.nNF,
        issuerCnpj,
        issuerName: infNFe.emit?.xNome,
        recipientCnpj,
        recipientName: infNFe.dest?.xNome,
        totalValue: this.toFloat(infNFe.total?.ICMSTot?.vNF),
        issueDate: infNFe.ide?.dhEmi ? new Date(infNFe.ide.dhEmi) : null,
        sefazStatus: proc.protNFe?.infProt?.cStat === '100' ? 'AUTHORIZED' : 'DENIED',
        protocol: proc.protNFe?.infProt?.nProt,
        nsu: document.nsu,
        source: 'DFE',
        xmlContent: document.xml,
      },
    });
  }

  private mapSitNFe(status?: string) {
    if (status === '1') return 'AUTHORIZED';
    if (status === '2') return 'DENIED';
    if (status === '3') return 'CANCELLED';
    return 'SUMMARY';
  }

  private formatError(error: any) {
    if (typeof error === 'string') return error;
    if (error?.response?.message) return error.response.message;
    if (error?.message) return error.message;
    return 'Erro desconhecido ao consultar NFeDistribuicaoDFe.';
  }

  private toFloat(value?: string) {
    return value ? parseFloat(value) : null;
  }

  private onlyDigits(value: string) {
    return value.replace(/\D/g, '');
  }
}
