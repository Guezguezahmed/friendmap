import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { SharingMode } from '@prisma/client';

describe('AuthService', () => {
  let service: AuthService;

  const mockPrismaService = {
    user: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  };

  const mockJwtService = {
    sign: jest.fn().mockReturnValue('mock-jwt-token'),
    verify: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: JwtService, useValue: mockJwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('register', () => {
    it('should successfully register a new user, hash password, and return JWT token', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      mockPrismaService.user.create.mockResolvedValue({
        id: 'user-uuid-1',
        email: 'alice@example.com',
        username: 'alice',
        avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=alice',
        createdAt: new Date(),
      });

      const result = await service.register({
        email: 'Alice@Example.com ',
        username: ' Alice ',
        password: 'securePassword123',
      });

      expect(result.accessToken).toBe('mock-jwt-token');
      expect(result.user.username).toBe('alice');
      expect(result.user.email).toBe('alice@example.com');
      expect(mockPrismaService.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'alice@example.com',
            username: 'alice',
            locationSetting: {
              create: {
                mode: SharingMode.EVERYONE,
                allowList: [],
                blockList: [],
              },
            },
          }),
        }),
      );
    });

    it('should reject registration if email is already registered', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue({
        id: 'existing-id',
        email: 'alice@example.com',
        username: 'other_username',
      });

      await expect(
        service.register({
          email: 'alice@example.com',
          username: 'alice_new',
          password: 'password123',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should reject registration if username is already taken', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue({
        id: 'existing-id',
        email: 'other@example.com',
        username: 'alice',
      });

      await expect(
        service.register({
          email: 'new_alice@example.com',
          username: 'alice',
          password: 'password123',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('should successfully authenticate user by email and return JWT', async () => {
      const hashedPassword = await bcrypt.hash('password123', 10);
      mockPrismaService.user.findFirst.mockResolvedValue({
        id: 'user-uuid-1',
        email: 'alice@example.com',
        username: 'alice',
        passwordHash: hashedPassword,
        avatarUrl: null,
        createdAt: new Date(),
      });

      const result = await service.login({
        identifier: 'alice@example.com',
        password: 'password123',
      });

      expect(result.accessToken).toBe('mock-jwt-token');
      expect(result.user.id).toBe('user-uuid-1');
      expect(mockJwtService.sign).toHaveBeenCalledWith(
        expect.objectContaining({ sub: 'user-uuid-1', email: 'alice@example.com' }),
      );
    });

    it('should successfully authenticate user by username', async () => {
      const hashedPassword = await bcrypt.hash('password123', 10);
      mockPrismaService.user.findFirst.mockResolvedValue({
        id: 'user-uuid-1',
        email: 'alice@example.com',
        username: 'alice',
        passwordHash: hashedPassword,
        avatarUrl: null,
        createdAt: new Date(),
      });

      const result = await service.login({
        identifier: 'alice',
        password: 'password123',
      });

      expect(result.accessToken).toBe('mock-jwt-token');
      expect(result.user.username).toBe('alice');
    });

    it('should reject login if user identifier does not exist', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue(null);

      await expect(
        service.login({
          identifier: 'nonexistent@example.com',
          password: 'password123',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should reject login if password does not match', async () => {
      const hashedPassword = await bcrypt.hash('correctPassword', 10);
      mockPrismaService.user.findFirst.mockResolvedValue({
        id: 'user-uuid-1',
        email: 'alice@example.com',
        username: 'alice',
        passwordHash: hashedPassword,
      });

      await expect(
        service.login({
          identifier: 'alice@example.com',
          password: 'wrongPassword',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('validateToken', () => {
    it('should return user record for a valid token payload', async () => {
      mockJwtService.verify.mockReturnValue({ sub: 'user-uuid-1' });
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        email: 'alice@example.com',
        username: 'alice',
        avatarUrl: null,
      });

      const user = await service.validateToken('valid-token');
      expect(user).toBeDefined();
      expect(user?.id).toBe('user-uuid-1');
    });

    it('should return null if token verification fails', async () => {
      mockJwtService.verify.mockImplementation(() => {
        throw new Error('jwt expired');
      });

      const user = await service.validateToken('expired-token');
      expect(user).toBeNull();
    });
  });
});
