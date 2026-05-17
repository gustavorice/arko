import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Builder, parseStringPromise } from 'xml2js';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DocumentsService {
  constructor(private prisma: PrismaService) {}

  async parseAndSaveXml(companyId: string, xmlString: string) {
    const company = await this.prisma.company.findUnique({ where: { id: companyId } });
    if (!company) throw new NotFoundException('Empresa nao encontrada.');

    let parsedXml;
    try {
      parsedXml = await parseStringPromise(xmlString, { explicitArray: false });
    } catch {
      throw new BadRequestException('Arquivo XML invalido ou mal formatado.');
    }

    const nfeProc = parsedXml.nfeProc;
    if (!nfeProc) throw new BadRequestException('O XML enviado nao possui a tag nfeProc.');

    const nfe = nfeProc.NFe?.infNFe;
    if (!nfe) throw new BadRequestException('Tag infNFe nao encontrada no XML.');

    const accessKey = String(nfe.$?.Id || '').replace('NFe', '');
    if (!/^\d{44}$/.test(accessKey)) {
      throw new BadRequestException('Chave de acesso da NF-e invalida.');
    }

    const issuerCnpj = nfe.emit?.CNPJ;
    const issuerName = nfe.emit?.xNome;
    const recipientCnpj = nfe.dest?.CNPJ || nfe.dest?.CPF;
    const recipientName = nfe.dest?.xNome;
    const companyCnpj = this.onlyDigits(company.cnpj);
    const isCompanyIssuer = this.onlyDigits(issuerCnpj || '') === companyCnpj;
    const isCompanyRecipient = this.onlyDigits(recipientCnpj || '') === companyCnpj;

    if (!isCompanyIssuer && !isCompanyRecipient) {
      throw new BadRequestException('O XML nao pertence ao CNPJ da empresa cadastrada.');
    }

    try {
      return await this.prisma.fiscalDocument.create({
        data: {
          companyId,
          accessKey,
          model: nfe.ide?.mod || '55',
          series: nfe.ide?.serie,
          number: nfe.ide?.nNF,
          issueDate: nfe.ide?.dhEmi ? new Date(nfe.ide.dhEmi) : null,
          issuerCnpj,
          issuerName,
          recipientCnpj,
          recipientName,
          totalValue: parseFloat(nfe.total?.ICMSTot?.vNF || '0'),
          protocol: nfeProc.protNFe?.infProt?.nProt,
          sefazStatus: nfeProc.protNFe?.infProt?.cStat === '100' ? 'AUTHORIZED' : 'DENIED',
          type: isCompanyIssuer ? 'OUT' : 'IN',
          source: 'UPLOAD',
          xmlContent: xmlString,
        },
      });
    } catch (e: any) {
      if (e.code === 'P2002') throw new ConflictException('Esta NF-e ja foi enviada anteriormente.');
      throw e;
    }
  }

  findByCompany(companyId: string) {
    return this.prisma.fiscalDocument.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async generateReturnInvoice(
    originalDocumentId: string,
    companyId: string,
    cfop: string,
    naturezaOperacao: string,
  ) {
    const original = await this.prisma.fiscalDocument.findUnique({
      where: { id: originalDocumentId },
    });

    if (!original) {
      throw new NotFoundException('Nota fiscal original nao encontrada no banco.');
    }

    if (original.companyId !== companyId) {
      throw new BadRequestException('Acesso negado para esta nota fiscal.');
    }

    if (original.type !== 'IN') {
      throw new BadRequestException('A devolucao deve partir de uma nota de entrada.');
    }

    if (!original.xmlContent) {
      throw new BadRequestException(
        'A nota original nao possui XML completo salvo. Envie o XML completo ou sincronize o DF-e completo antes de gerar devolucao.',
      );
    }

    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { defaultEnvironment: true },
    });
    if (!company) throw new NotFoundException('Empresa nao encontrada.');

    const returnXml = await this.buildReturnInvoiceXml(
      original,
      cfop,
      naturezaOperacao,
      company.defaultEnvironment === 'PRODUCAO' ? '1' : '2',
    );
    const returnAccessKey = `RETURN-${original.accessKey}-${Date.now()}`;

    const generatedDoc = await this.prisma.fiscalDocument.create({
      data: {
        companyId: original.companyId,
        accessKey: returnAccessKey,
        model: '55',
        series: '1',
        number: null,
        issueDate: new Date(),
        issuerCnpj: original.recipientCnpj,
        issuerName: original.recipientName,
        recipientCnpj: original.issuerCnpj,
        recipientName: original.issuerName,
        totalValue: original.totalValue,
        type: 'OUT',
        sefazStatus: 'XML_GENERATED',
        source: 'EMISSAO',
        xmlContent: returnXml,
      },
    });

    const returnInvoice = await this.prisma.returnInvoice.create({
      data: {
        originalDocumentId: original.id,
        generatedDocumentId: generatedDoc.id,
        status: 'XML_GENERATED',
        reason: `${naturezaOperacao} | CFOP ${cfop}`,
      },
    });

    return { generatedDoc, returnInvoice };
  }

  async getXml(documentId: string, companyId: string) {
    const document = await this.prisma.fiscalDocument.findUnique({
      where: { id: documentId },
      select: { companyId: true, accessKey: true, xmlContent: true },
    });

    if (!document) throw new NotFoundException('Documento fiscal nao encontrado.');
    if (document.companyId !== companyId) {
      throw new BadRequestException('Acesso negado para esta nota fiscal.');
    }
    if (!document.xmlContent) throw new NotFoundException('Este documento nao possui XML salvo.');

    return {
      accessKey: document.accessKey,
      xml: document.xmlContent,
    };
  }

  private async buildReturnInvoiceXml(
    original: any,
    cfop: string,
    naturezaOperacao: string,
    tpAmb: '1' | '2',
  ) {
    const parsed = await parseStringPromise(original.xmlContent, { explicitArray: false });
    const nfeProc = parsed.nfeProc || parsed.procNFe;
    const infNFe = nfeProc?.NFe?.infNFe;

    if (!infNFe) {
      throw new BadRequestException('XML original nao contem infNFe para gerar devolucao.');
    }

    const originalKey = original.accessKey;
    const now = new Date().toISOString();
    const items = Array.isArray(infNFe.det) ? infNFe.det : [infNFe.det].filter(Boolean);
    const emitFromDest = infNFe.dest || {};
    const destFromEmit = infNFe.emit || {};
    const issuerUf = emitFromDest.enderDest?.UF || infNFe.ide?.cUF || originalKey.substring(0, 2);
    const recipientUf = destFromEmit.enderEmit?.UF;
    const idDest = issuerUf && recipientUf && issuerUf !== recipientUf ? '2' : '1';

    const returnItems = items.map((item: any, index: number) => ({
      $: { nItem: String(index + 1) },
      prod: {
        ...item.prod,
        CFOP: cfop,
      },
      imposto: item.imposto,
    }));

    const xmlObj = {
      NFe: {
        $: { xmlns: 'http://www.portalfiscal.inf.br/nfe' },
        infNFe: {
          $: { versao: '4.00' },
          ide: {
            cUF: originalKey.substring(0, 2),
            cNF: String(Date.now()).slice(-8).padStart(8, '0'),
            natOp: naturezaOperacao,
            mod: '55',
            serie: '1',
            nNF: '0',
            dhEmi: now,
            dhSaiEnt: now,
            tpNF: '1',
            idDest,
            cMunFG: emitFromDest.enderDest?.cMun || infNFe.ide?.cMunFG,
            tpImp: '1',
            tpEmis: '1',
            cDV: '0',
            tpAmb,
            finNFe: '4',
            indFinal: infNFe.ide?.indFinal || '0',
            indPres: infNFe.ide?.indPres || '9',
            procEmi: '0',
            verProc: 'NFeArko-1.0',
            NFref: { refNFe: originalKey },
          },
          emit: this.normalizePartyForXml(emitFromDest, 'emit'),
          dest: this.normalizePartyForXml(destFromEmit, 'dest'),
          det: returnItems,
          total: infNFe.total,
          transp: { modFrete: '9' },
          pag: { detPag: { tPag: '90', vPag: '0.00' } },
          infAdic: {
            infCpl: `NF-e de devolucao referente a chave ${originalKey}. Gerada pelo NFe Arko.`,
          },
        },
      },
    };

    return new Builder({
      xmldec: { version: '1.0', encoding: 'UTF-8' },
      renderOpts: { pretty: true },
    }).buildObject(xmlObj);
  }

  private normalizePartyForXml(party: any, kind: 'emit' | 'dest') {
    const clone = { ...party };

    if (kind === 'emit') {
      delete clone.indIEDest;
      delete clone.email;
    }

    return clone;
  }

  private onlyDigits(value: string) {
    return value.replace(/\D/g, '');
  }
}
