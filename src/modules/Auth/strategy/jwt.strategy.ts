import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRepository } from 'src/modules/User/user.repository';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly userRepository: UserRepository,
  ) {
    const secret = configService.get<string>('JWT_SECRET');
    if (!secret) {
      throw new Error('JWT_SECRET no está definida en las variables de entorno');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  /**
   * El usuario y su rol se leen de la base en cada request: un cambio de rol
   * aplica al instante (antes había que esperar a que venciera el JWT) y un
   * usuario borrado, desactivado o con la contraseña cambiada (tokenVersion)
   * pierde la sesión.
   */
  async validate(payload: any) {
    const user = await this.userRepository.findByIdWithRole(payload.sub);
    // Los tokens emitidos antes de existir tokenVersion no traen `tv`.
    const tokenVersion = payload.tv ?? 0;
    if (!user || !user.isActive || tokenVersion !== user.tokenVersion) {
      throw new UnauthorizedException(
        'Tu sesión ya no es válida. Volvé a iniciar sesión.',
      );
    }

    return {
      userId: user.id,
      email: user.email,
      role: user.role,
    };
  }
}
