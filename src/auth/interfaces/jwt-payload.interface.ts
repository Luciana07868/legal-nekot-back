import { UserRole } from '../../users/schemas/user.schema';

export interface JwtPayload {
  sub: string;
  username: string;
  email: string;
  role: UserRole;
}
