import type { LoginResponse, MeResponse, RefreshResponse, Role } from '@ikp/shared';

import { AppError } from '../../common/errors.js';
import type { DbPool } from '../../infrastructure/db/db-pool.js';
import { MembershipsRepository } from './memberships.repository.js';
import { hashPassword, verifyPassword } from './password.js';
import { RefreshTokenRepository } from './refresh-token.repository.js';
import {
  generateRefreshToken,
  hashRefreshToken,
  refreshTokenExpiry,
  signAccessToken,
  type TokenConfig,
} from './tokens.js';
import { UsersRepository } from './users.repository.js';

const INVALID_CREDENTIALS = 'Invalid email or password.';
const INVALID_REFRESH_TOKEN = 'Invalid or expired refresh token.';

export interface AuthServiceDeps {
  pool: DbPool;
  tokenConfig: TokenConfig;
  now?: () => Date;
}

export class AuthService {
  private readonly users: UsersRepository;
  private readonly memberships: MembershipsRepository;
  private readonly refreshTokens: RefreshTokenRepository;
  private readonly now: () => Date;

  constructor(private readonly deps: AuthServiceDeps) {
    this.users = new UsersRepository(deps.pool);
    this.memberships = new MembershipsRepository(deps.pool);
    this.refreshTokens = new RefreshTokenRepository(deps.pool);
    this.now = deps.now ?? (() => new Date());
  }

  async login(email: string, password: string): Promise<LoginResponse> {
    const user = await this.users.findByEmail(email);
    if (!user || user.status !== 'ACTIVE') {
      throw AppError.unauthorized(INVALID_CREDENTIALS);
    }

    const passwordMatches = await verifyPassword(password, user.passwordHash);
    if (!passwordMatches) {
      throw AppError.unauthorized(INVALID_CREDENTIALS);
    }

    return {
      user: { id: user.id, name: user.name, email: user.email },
      ...(await this.startSession(user.id)),
    };
  }

  async refresh(refreshToken: string): Promise<RefreshResponse> {
    const stored = await this.refreshTokens.findByHash(hashRefreshToken(refreshToken));
    if (!stored) {
      throw AppError.unauthorized(INVALID_REFRESH_TOKEN);
    }
    if (stored.revoked_at !== null || stored.expires_at.getTime() < this.now().getTime()) {
      throw AppError.unauthorized(INVALID_REFRESH_TOKEN);
    }

    await this.refreshTokens.revoke(stored.id);
    // An account suspended since signing in must not stay signed in.
    const user = await this.users.findById(stored.user_id);
    if (!user || user.status !== 'ACTIVE') {
      throw AppError.unauthorized(INVALID_REFRESH_TOKEN);
    }
    return this.startSession(stored.user_id);
  }

  /** Changes the password and signs out every other device. */
  async changePassword(userId: string, current: string, next: string): Promise<RefreshResponse> {
    const user = await this.users.findById(userId);
    if (!user || !(await verifyPassword(current, user.passwordHash))) {
      throw new AppError('VALIDATION_ERROR', 'Your current password is not right.', 422, {
        current_password: ['Your current password is not right.'],
      });
    }
    if (current === next) {
      throw new AppError('VALIDATION_ERROR', 'Choose a password you have not used here.', 422, {
        new_password: ['Choose a password you have not used here.'],
      });
    }
    await this.users.setPassword(userId, await hashPassword(next), { temporary: false });
    await this.refreshTokens.revokeAll(userId);
    return this.startSession(userId);
  }

  private async startSession(userId: string): Promise<RefreshResponse> {
    const accessToken = await signAccessToken(userId, this.deps.tokenConfig);
    const refreshToken = generateRefreshToken();
    await this.refreshTokens.create(
      userId,
      hashRefreshToken(refreshToken),
      refreshTokenExpiry(this.deps.tokenConfig.refreshTtlDays, this.now()),
    );
    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: this.deps.tokenConfig.accessTtlMinutes * 60,
    };
  }

  async logout(refreshToken: string): Promise<void> {
    const stored = await this.refreshTokens.findByHash(hashRefreshToken(refreshToken));
    if (stored && stored.revoked_at === null) {
      await this.refreshTokens.revoke(stored.id);
    }
  }

  async me(userId: string): Promise<MeResponse> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw AppError.unauthorized('User no longer exists.');
    }
    const memberships = await this.memberships.findMemberships(userId);
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      must_change_password: user.mustChangePassword,
      memberships: memberships.map((m) => ({
        institution_id: m.institution_id,
        institution_name: m.institution_name,
        role: m.role as Role,
        department: m.department,
        course: m.course,
        semester: m.semester,
      })),
    };
  }
}
