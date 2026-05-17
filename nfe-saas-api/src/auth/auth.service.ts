import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { jwtExpiresIn } from './jwt-options';

type RegisterInput = {
  companyName: string;
  cnpj: string;
  uf?: string;
  email: string;
  password: string;
  name?: string;
};

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async register(data: RegisterInput) {
    this.assertPassword(data.password);
    const email = data.email.trim().toLowerCase();
    const cnpj = this.onlyDigits(data.cnpj);

    if (cnpj.length !== 14) throw new BadRequestException('CNPJ invalido.');

    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) throw new ConflictException('E-mail ja cadastrado.');

    const existingCompany = await this.prisma.company.findUnique({ where: { cnpj } });
    if (existingCompany) throw new ConflictException('CNPJ ja cadastrado.');

    const passwordHash = await hash(data.password, 12);
    const user = await this.prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          cnpj,
          companyName: data.companyName,
          uf: data.uf?.toUpperCase(),
        },
      });

      return tx.user.create({
        data: {
          companyId: company.id,
          email,
          name: data.name,
          passwordHash,
          role: 'ADMIN',
        },
        include: { company: true },
      });
    });

    return this.session(user);
  }

  async login(emailInput: string, password: string) {
    const email = emailInput.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { company: true },
    });

    if (!user?.passwordHash) throw new UnauthorizedException('Credenciais invalidas.');

    const valid = await compare(password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Credenciais invalidas.');

    return this.session(user);
  }

  private async session(user: any) {
    const payload = {
      sub: user.id,
      companyId: user.companyId,
      email: user.email,
      role: user.role,
    };

    return {
      accessToken: await this.jwtService.signAsync(payload, {
        secret: process.env.JWT_SECRET || 'dev-only-change-this-jwt-secret',
        expiresIn: jwtExpiresIn(),
      }),
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        companyId: user.companyId,
        company: user.company
          ? {
              id: user.company.id,
              cnpj: user.company.cnpj,
              companyName: user.company.companyName,
              uf: user.company.uf,
              defaultEnvironment: user.company.defaultEnvironment,
            }
          : undefined,
      },
    };
  }

  private assertPassword(password: string) {
    if (!password || password.length < 10) {
      throw new BadRequestException('A senha deve ter pelo menos 10 caracteres.');
    }
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
      throw new BadRequestException('A senha deve ter letras maiusculas, minusculas e numeros.');
    }
  }

  private onlyDigits(value: string) {
    return value.replace(/\D/g, '');
  }
}
