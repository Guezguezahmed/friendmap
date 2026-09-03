import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { SharingMode } from '@prisma/client';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: dto.email.toLowerCase().trim() },
          { username: dto.username.toLowerCase().trim() },
        ],
      },
    });

    if (existingUser) {
      if (existingUser.email.toLowerCase() === dto.email.toLowerCase().trim()) {
        throw new ConflictException('Email address is already registered');
      }
      throw new ConflictException('Username is already taken');
    }

    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(dto.password, saltRounds);
    const cleanUsername = dto.username.toLowerCase().trim();
    const cleanEmail = dto.email.toLowerCase().trim();

    try {
      const user = await this.prisma.user.create({
        data: {
          email: cleanEmail,
          username: cleanUsername,
          passwordHash,
          avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=${cleanUsername}`,
          locationSetting: {
            create: {
              mode: SharingMode.EVERYONE,
              allowList: [],
              blockList: [],
            },
          },
        },
        select: {
          id: true,
          email: true,
          username: true,
          avatarUrl: true,
          createdAt: true,
        },
      });

      const token = this.generateToken(user.id, user.email, user.username);
      return {
        user,
        accessToken: token,
      };
    } catch (error: unknown) {
      this.logger.error('Failed to register user', error instanceof Error ? error.stack : error);
      throw new InternalServerErrorException('Registration failed. Please try again.');
    }
  }

  async login(dto: LoginDto) {
    const identifier = dto.identifier.toLowerCase().trim();
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email/username or password');
    }

    const isMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid email/username or password');
    }

    const token = this.generateToken(user.id, user.email, user.username);
    return {
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt,
      },
      accessToken: token,
    };
  }

  async validateToken(token: string) {
    try {
      const payload = this.jwtService.verify(token);
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          email: true,
          username: true,
          avatarUrl: true,
        },
      });
      return user;
    } catch {
      return null;
    }
  }

  private generateToken(userId: string, email: string, username: string): string {
    return this.jwtService.sign({
      sub: userId,
      email,
      username,
    });
  }
}
