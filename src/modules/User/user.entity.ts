// src/entities/user.entity.ts
import {
  Entity,
  PrimaryKey,
  Property,
  ManyToOne,
  OneToMany,
  Collection,
  Opt,
} from '@mikro-orm/core';
import { Role } from '../Role/role.entity';

import { StudentProfile } from '../Profile/entity/student_profile.entity';
import { AdminProfile } from '../Profile/entity/admin_profile.entity';
import { RoleName } from 'src/shared/Types/roles.enum';

@Entity()
export class User {
  @PrimaryKey()
  id!: number;

  @Property({ unique: true })
  email!: string;

  // hidden: nunca se serializa, aunque un endpoint devuelva la entidad con
  // el user poblado (ej. GET /career-requests).
  @Property({ hidden: true })
  password!: string;

  @Property()
  firstName!: string;

  @Property()
  lastName!: string;

  @ManyToOne(() => Role)
  role!: Role;

  @Property({ nullable: true })
  avatar?: string;

  @Property()
  isActive: boolean = true;

  // Los tokens de invitación y de reset se guardan hasheados (SHA-256): el
  // valor en claro solo viaja en el link del mail. Ver Auth/token.util.ts.
  @Property({ nullable: true, hidden: true })
  inviteToken?: string;

  @Property({ nullable: true, hidden: true })
  inviteTokenExpiresAt?: Date;

  @Property({ nullable: true, hidden: true })
  passwordResetToken?: string;

  @Property({ nullable: true, hidden: true })
  passwordResetTokenExpiresAt?: Date;

  // Se incrementa al cambiar la contraseña: los JWT emitidos antes dejan de
  // valer (JwtStrategy compara el claim `tv` contra este valor).
  @Property({ default: 0, hidden: true })
  tokenVersion: Opt<number> = 0;

  @Property()
  createdAt?: Date = new Date();

  @Property({ onUpdate: () => new Date() })
  updatedAt?: Date = new Date();

  @OneToMany(() => StudentProfile, (profile) => profile.user)
  studentProfiles = new Collection<StudentProfile>(this);

  @OneToMany(() => AdminProfile, (profile) => profile.user)
  adminProfiles = new Collection<AdminProfile>(this);

  hasRole(roleName: RoleName[]) {
    return roleName.some((name) => this.role.name == name);
  }
}
