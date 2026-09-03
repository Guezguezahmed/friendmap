import { IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @IsString()
  @IsNotEmpty({ message: 'Email or username is required' })
  identifier!: string; // allows logging in with email or username

  @IsString()
  @IsNotEmpty({ message: 'Password is required' })
  password!: string;
}
