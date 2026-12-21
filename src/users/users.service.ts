import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument, UserRole } from './schemas/user.schema';

export interface CreateUserInput {
  name: string;
  username: string;
  email: string;
  password?: string;
  googleId?: string;
  role?: UserRole;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {}

  async create(input: CreateUserInput): Promise<UserDocument> {
    const createdUser = new this.userModel(input);
    return createdUser.save();
  }

  async findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  async findByEmailOrUsername(
    email: string,
    username: string,
  ): Promise<UserDocument | null> {
    return this.userModel
      .findOne({
        $or: [
          { email: email.toLowerCase().trim() },
          { username: username.toLowerCase().trim() },
        ],
      })
      .exec();
  }

  async findByIdentifierWithPassword(
    identifier: string,
  ): Promise<UserDocument | null> {
    const normalized = identifier.toLowerCase().trim();
    return this.userModel
      .findOne({
        $or: [{ email: normalized }, { username: normalized }],
      })
      .select('+password')
      .exec();
  }

  async findByEmailOrGoogleId(
    email: string,
    googleId: string,
  ): Promise<UserDocument | null> {
    return this.userModel
      .findOne({
        $or: [{ googleId }, { email: email.toLowerCase().trim() }],
      })
      .exec();
  }

  async linkGoogleId(
    userId: string,
    googleId: string,
  ): Promise<UserDocument | null> {
    return this.userModel
      .findByIdAndUpdate(userId, { $set: { googleId } }, { new: true })
      .exec();
  }

  async findByUsername(username: string): Promise<UserDocument | null> {
    return this.userModel
      .findOne({ username: username.toLowerCase().trim() })
      .exec();
  }
}
