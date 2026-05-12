import { Injectable, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { parseStringPromise } from 'xml2js';

@Injectable()
export class DocumentsService {
  constructor(private prisma: PrismaService) {}

  async parseAndSaveXml(companyId: string, xmlString: string) {
    let parsedXml;
    try {
      parsedXml = await parseStringPromise(xmlString, { explicitArray: false });
    } catch (error) {
      throw new BadRequestException('Arquivo XML inválido ou mal formatado.');
    }

    const nfeProc = parsedXml.nfeProc;
    if (!nfeProc) throw new BadRequestException('O XML enviado não possui a tag nfeProc.');

    const nfe = nfeProc.NFe?.infNFe;
    if (!nfe) throw new BadRequestException('Tag infNFe não encontrada no XML.');

    const accessKey = nfe.$.Id.replace('NFe', '');
    const model = nfe.ide?.mod || '55';
    const series = nfe.ide?.serie;
    const number = nfe.ide?.nNF;
    const issueDate = new Date(nfe.ide?.dhEmi);
    const issuerCnpj = nfe.emit?.CNPJ;
    const issuerName = nfe.emit?.xNome;
    const recipientCnpj = nfe.dest?.CNPJ || nfe.dest?.CPF;
    const recipientName = nfe.dest?.xNome;
    const totalValue = parseFloat(nfe.total?.ICMSTot?.vNF || '0');
    const protocol = nfeProc.protNFe?.infProt?.nProt;
    const sefazStatus = nfeProc.protNFe?.infProt?.cStat === '100' ? 'AUTHORIZED' : 'DENIED';

    try {
      return await this.prisma.fiscalDocument.create({
        data: {
          companyId,
          accessKey,
          model,
          series,
          number,
          issueDate,
          issuerCnpj,
          issuerName,
          recipientCnpj,
          recipientName,
          totalValue,
          protocol,
          sefazStatus,
          type: 'IN',
          source: 'UPLOAD',
        }
      });
    } catch (e: any) {
      if (e.code === 'P2002') throw new ConflictException('Esta NF-e já foi enviada anteriormente.');
      throw e;
    }
  }

  async generateReturnInvoice(originalDocumentId: string, cfop: string, naturezaOperacao: string) {
    // 1. Busca a nota de entrada original
    const original = await this.prisma.fiscalDocument.findUnique({
      where: { id: originalDocumentId }
    });

    if (!original) {
      throw new NotFoundException('Nota fiscal original não encontrada no banco.');
    }

    // 2. Simulação: Cria o registro da nova Nota de Saída (Devolução)
    // Em produção, isso iria assinar o XML com node-sped-nfe e bater no WebService de Autorização da Sefaz
    const generatedDoc = await this.prisma.fiscalDocument.create({
      data: {
        companyId: original.companyId,
        accessKey: '3526' + Date.now().toString() + 'DEVOLUCAO' + Math.floor(Math.random() * 1000), // Fake Key
        model: '55',
        series: '1',
        number: Math.floor(Math.random() * 100000).toString(),
        issueDate: new Date(),
        issuerCnpj: original.recipientCnpj,
        issuerName: original.recipientName,
        recipientCnpj: original.issuerCnpj,
        recipientName: original.issuerName,
        totalValue: original.totalValue,
        type: 'OUT',
        sefazStatus: 'AUTHORIZED', // Simulando que a Sefaz aprovou a devolução
        source: 'EMISSAO'
      }
    });

    // 3. Salva a rastreabilidade da devolução referenciando a original
    const returnInvoice = await this.prisma.returnInvoice.create({
      data: {
        originalDocumentId: original.id,
        generatedDocumentId: generatedDoc.id,
        status: 'AUTHORIZED',
        reason: naturezaOperacao
      }
    });

    return { generatedDoc, returnInvoice };
  }
}
