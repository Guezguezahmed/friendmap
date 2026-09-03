import { IsNotEmpty, IsString } from 'class-validator';

export class CreateFriendRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Recipient email or username is required' })
  identifier!: string; // email or username
}
