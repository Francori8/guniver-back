import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UserRepository } from '../User/user.repository';
import { MailService } from '../Mail/mail.service';
import { generateToken } from './token.util';

const RESET_TOKEN_TTL_HOURS = 1;

// Hash bcrypt de una contraseña aleatoria descartada. Se compara contra él
// cuando el email no existe, para que el tiempo de respuesta del login no
// revele qué emails están registrados.
const DUMMY_PASSWORD_HASH =
  '$2b$10$a9Glzu5G3a6C5a.zYU17I.u3B/ZRZfrdEVNYO3sKmkLc4BWH0hFqe';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private userService: UserRepository,
    private jwtService: JwtService,
    private mailService: MailService,
    private configService: ConfigService,
  ) {}

  /**
   * null para cualquier combinación inválida (email inexistente, sin
   * contraseña, contraseña incorrecta): LocalStrategy responde siempre
   * "Credenciales inválidas", sin distinguir si el email existe.
   */
  async validateUser(email: string, password: string): Promise<any> {
    const user = await this.userService.findByEmail(email);

    const passwordMatches = await bcrypt.compare(
      password ?? '',
      user?.password || DUMMY_PASSWORD_HASH,
    );
    if (!user || !user.password || !passwordMatches) {
      return null;
    }

    // Solo se llega acá con la contraseña correcta, así que avisar que la
    // cuenta no está activa no le revela nada a quien no la conoce.
    if (!user.isActive) {
      throw new UnauthorizedException(
        'Tu cuenta todavía no está activa. Revisá el mail de invitación.',
      );
    }

    const { password: _password, ...result } = user;
    return result;
  }

  async login(user: any) {
    const payload = {
      email: user.email,
      sub: user.id,
      role: user.role,
      tv: user.tokenVersion ?? 0,
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      },
    };
  }

  async activateAccount(token: string, password: string) {
    const user = await this.userService.findByInviteToken(token);
    if (!user) {
      throw new BadRequestException('El link de activación no es válido');
    }
    if (!user.inviteTokenExpiresAt || user.inviteTokenExpiresAt < new Date()) {
      throw new BadRequestException('El link de activación venció');
    }

    user.password = await bcrypt.hash(password, 10);
    user.isActive = true;
    user.inviteToken = undefined;
    user.inviteTokenExpiresAt = undefined;
    await this.userService.save(user);

    return this.login(user);
  }

  async forgotPassword(email: string): Promise<void> {
    const user = await this.userService.findByEmail(email);
    // No revelar si el email existe o no: el caller siempre recibe éxito.
    if (!user) return;

    // Campo propio del reset: no pisa una invitación pendiente.
    const { token, hash } = generateToken();
    user.passwordResetToken = hash;
    user.passwordResetTokenExpiresAt = new Date(
      Date.now() + RESET_TOKEN_TTL_HOURS * 60 * 60 * 1000,
    );
    await this.userService.save(user);

    const frontendUrl = this.configService.get('FRONTEND_URL');
    const resetUrl = `${frontendUrl}/reset-password?token=${token}`;
    // Sin await: esperar al proveedor de mails haría que la respuesta tarde
    // más cuando el email existe, y eso permitiría enumerar emails.
    this.mailService
      .sendPasswordResetEmail(user.email, user.firstName, resetUrl)
      .catch((err) =>
        this.logger.error(`No se pudo enviar el mail de reset: ${err?.message}`),
      );
  }

  async resetPassword(token: string, password: string) {
    const user = await this.userService.findByPasswordResetToken(token);
    if (!user) {
      throw new BadRequestException('El link de restablecimiento no es válido');
    }
    if (
      !user.passwordResetTokenExpiresAt ||
      user.passwordResetTokenExpiresAt < new Date()
    ) {
      throw new BadRequestException('El link de restablecimiento venció');
    }

    user.password = await bcrypt.hash(password, 10);
    user.passwordResetToken = undefined;
    user.passwordResetTokenExpiresAt = undefined;
    // El link llegó al mail del usuario, igual que la invitación: si la cuenta
    // nunca se había activado, queda activa y la invitación ya no hace falta.
    user.isActive = true;
    user.inviteToken = undefined;
    user.inviteTokenExpiresAt = undefined;
    // Cierra las sesiones abiertas (por ejemplo, la de quien tenía la
    // contraseña vieja).
    user.tokenVersion += 1;
    await this.userService.save(user);

    return this.login(user);
  }

  /**
   * Invalida los demás JWT del usuario y devuelve uno nuevo, para que la
   * sesión desde la que se cambió la contraseña siga abierta.
   */
  async changePassword(
    userId: number,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ access_token: string }> {
    const user = await this.userService.findByIdWithRole(userId);
    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado');
    }

    const isValid = await bcrypt.compare(currentPassword, user.password);
    if (!isValid) {
      throw new BadRequestException('La contraseña actual es incorrecta');
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.tokenVersion += 1;
    await this.userService.save(user);

    const { access_token } = await this.login(user);
    return { access_token };
  }
}
