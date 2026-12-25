import { Migration } from '@mikro-orm/migrations';

export class Migration20261225233936 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table "user" add column "password_reset_token" varchar(255) null, add column "password_reset_token_expires_at" timestamptz null, add column "token_version" int not null default 0;`);

    // Los tokens pasan a guardarse hasheados (SHA-256, ver Auth/token.util.ts).
    // Los ya emitidos se hashean acá, así los links de mails enviados antes del
    // deploy siguen funcionando. Un usuario activo solo puede tener un token
    // de reset (la invitación se borra al activar): pasa a su columna nueva.
    this.addSql(`update "user" set "password_reset_token" = encode(sha256(convert_to("invite_token", 'UTF8')), 'hex'), "password_reset_token_expires_at" = "invite_token_expires_at", "invite_token" = null, "invite_token_expires_at" = null where "invite_token" is not null and "is_active" = true;`);
    this.addSql(`update "user" set "invite_token" = encode(sha256(convert_to("invite_token", 'UTF8')), 'hex') where "invite_token" is not null;`);
  }

  override async down(): Promise<void> {
    // Los hashes no se pueden revertir: después de bajar esta migración, las
    // invitaciones pendientes hay que reenviarlas.
    this.addSql(`alter table "user" drop column "password_reset_token", drop column "password_reset_token_expires_at", drop column "token_version";`);
  }

}
