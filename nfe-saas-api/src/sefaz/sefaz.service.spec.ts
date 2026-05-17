import { Test, TestingModule } from '@nestjs/testing';
import { SefazService } from './sefaz.service';
import { PrismaService } from '../prisma/prisma.service';
import { CertificatesService } from '../certificates/certificates.service';

describe('SefazService', () => {
  let service: SefazService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SefazService,
        {
          provide: PrismaService,
          useValue: {
            company: {
              findUnique: jest.fn(),
            },
          },
        },
        {
          provide: CertificatesService,
          useValue: {
            getActiveCertificateMaterial: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<SefazService>(SefazService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
