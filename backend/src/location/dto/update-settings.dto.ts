import { IsArray, IsEnum, IsOptional, IsString } from 'class-validator';
import { SharingMode } from '@prisma/client';

export class UpdateLocationSettingsDto {
  @IsEnum(SharingMode, { message: 'Invalid sharing mode. Must be GHOST, EVERYONE, SELECTED, or EXCEPT' })
  mode!: SharingMode;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowList?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  blockList?: string[];
}
