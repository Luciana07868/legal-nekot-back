import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { UserDocument, UserRole } from '../users/schemas/user.schema';
import { UsersService } from '../users/users.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { JwtPayload } from './interfaces/jwt-payload.interface';

const BCRYPT_SALT_ROUNDS = 10;
const RESET_TOKEN_TTL_MS = 3600000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly googleClient: OAuth2Client;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    this.googleClient = new OAuth2Client(
      this.configService.get<string>('GOOGLE_CLIENT_ID'),
    );
  }

  async register(registerDto: RegisterDto) {
    const existing = await this.usersService.findByEmailOrUsername(
      registerDto.email,
      registerDto.username,
    );
    if (existing) {
      throw new ConflictException(
        'El correo electrónico o nombre de usuario ya está registrado',
      );
    }

    const passwordHash = await bcrypt.hash(
      registerDto.password,
      BCRYPT_SALT_ROUNDS,
    );

    const user = await this.usersService.create({
      name: registerDto.name,
      username: registerDto.username,
      email: registerDto.email,
      password: passwordHash,
      role: UserRole.CLIENT,
      ...(registerDto.timezone ? { timezone: registerDto.timezone } : {}),
      ...(registerDto.acceptsDataPolicy
        ? { dataAuthorizationDate: new Date() }
        : {}),
    });

    return this.buildAuthResponse(user);
  }

  async login(loginDto: LoginDto) {
    const user = await this.usersService.findByIdentifierWithPassword(
      loginDto.identifier,
    );
    if (!user || !user.password) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const isPasswordValid = await bcrypt.compare(
      loginDto.password,
      user.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    return this.buildAuthResponse(user);
  }

  async loginWithGoogle(credential: string) {
    const clientId = this.configService.get<string>('GOOGLE_CLIENT_ID');
    if (!clientId) {
      throw new InternalServerErrorException(
        'GOOGLE_CLIENT_ID no está configurado',
      );
    }

    let payload;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Token de Google inválido');
    }

    if (!payload?.sub || !payload?.email || !payload.email_verified) {
      throw new UnauthorizedException(
        'No se pudo verificar la cuenta de Google',
      );
    }

    let user = await this.usersService.findByEmailOrGoogleId(
      payload.email,
      payload.sub,
    );

    if (user) {
      if (!user.googleId) {
        user =
          (await this.usersService.linkGoogleId(user.id, payload.sub)) ?? user;
      }
    } else {
      const username = await this.generateUniqueUsername(payload.email);
      user = await this.usersService.create({
        name: payload.name?.trim() || username,
        username,
        email: payload.email,
        googleId: payload.sub,
        role: UserRole.CLIENT,
      });
    }

    return this.buildAuthResponse(user);
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto) {
    const user = await this.usersService.findByEmail(forgotPasswordDto.email);

    if (user) {
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

      await this.usersService.setResetPasswordToken(user.id, token, expiresAt);

      if (this.configService.get<string>('NODE_ENV') !== 'production') {
        const frontendUrl = this.configService.get<string>(
          'FRONTEND_URL',
          'http://localhost:5173',
        );
        const resetLink = `${frontendUrl.replace(/\/+$/, '')}/reset-password?token=${token}`;
        this.logger.log(
          `[DEV] Password reset para ${user.email} | Token: ${token} | Enlace: ${resetLink}`,
        );
      }
    }

    return {
      message:
        'Si el correo está registrado, recibirás instrucciones para restablecer tu contraseña.',
    };
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    const user = await this.usersService.findByValidResetToken(
      resetPasswordDto.token,
    );
    if (!user) {
      throw new BadRequestException('El token es inválido o ha expirado');
    }

    const passwordHash = await bcrypt.hash(
      resetPasswordDto.newPassword,
      BCRYPT_SALT_ROUNDS,
    );

    await this.usersService.updatePasswordAndClearResetToken(
      user.id,
      passwordHash,
    );

    return {
      message: 'Contraseña restablecida correctamente',
    };
  }

  async changePassword(userId: string, changePasswordDto: ChangePasswordDto) {
    const user = await this.usersService.findByIdWithPassword(userId);
    if (!user) {
      throw new UnauthorizedException('Usuario no autorizado');
    }
    if (!user.password) {
      throw new BadRequestException(
        'La cuenta no tiene una contraseña local configurada',
      );
    }

    const isCurrentValid = await bcrypt.compare(
      changePasswordDto.currentPassword,
      user.password,
    );
    if (!isCurrentValid) {
      throw new UnauthorizedException('La contraseña actual es incorrecta');
    }

    const passwordHash = await bcrypt.hash(
      changePasswordDto.newPassword,
      BCRYPT_SALT_ROUNDS,
    );

    await this.usersService.updatePassword(user.id, passwordHash);

    return {
      message: 'Contraseña actualizada correctamente',
    };
  }

  private async generateUniqueUsername(email: string): Promise<string> {
    const rawBase = email
      .split('@')[0]
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');
    const base = rawBase.length >= 3 ? rawBase : `user_${rawBase || 'nekot'}`;

    let candidate = base;
    let counter = 1;
    while (await this.usersService.findByUsername(candidate)) {
      candidate = `${base}_${counter}`;
      counter += 1;
    }
    return candidate;
  }

  private buildAuthResponse(user: UserDocument) {
    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
    };

    const userObject = user.toJSON();

    return {
      access_token: this.jwtService.sign(payload),
      user: userObject,
    };
  }
}
