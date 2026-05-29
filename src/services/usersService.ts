import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import User from '../models/user.schema';
import { ENV } from '../utils/envConfig';
import { throwError } from '../utils/helpers';
import { formattedApiResponse } from '../utils/responseHandler';
import { statusCodes } from '../utils/statusCodes';

const SALT_ROUNDS = 10;

export class UsersService {
  async register(email: string, password: string) {
    if (!email || !password) {
      throwError('Email and password are required', 400);
    }

    const normalizedEmail = email.toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });

    if (existing) {
      throwError('Email already registered', 409);
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await User.create({
      email: normalizedEmail,
      passwordHash,
    });

    const token = this.signToken(user._id.toString(), user.email);

    return formattedApiResponse(true, statusCodes.CREATED, {
      accessToken: token,
      user: {
        id: user._id.toString(),
        email: user.email,
        createdAt: user.createdAt,
      },
    }, 'User registered successfully');
  }

  async login(email: string, password: string) {
    if (!email || !password) {
      throwError('Email and password are required', 400);
    }

    const normalizedEmail = email.toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      throwError('Invalid credentials', 401);
      return;
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      throwError('Invalid credentials', 401);
    }

    const token = this.signToken(user._id.toString(), user.email);

    return formattedApiResponse(true, statusCodes.OK, {
      accessToken: token,
      user: {
        id: user._id.toString(),
        email: user.email,
        createdAt: user.createdAt,
      },
    }, 'Login successful');
  }

  private signToken(userId: string, email: string): string {
    const payload = { sub: userId, email };
    return jwt.sign(payload, ENV.JWT_SECRET, { expiresIn: '24h' });
  }
}

export const usersService = new UsersService();
