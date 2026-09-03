import { IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class PublishLocationDto {
  @IsLatitude({ message: 'Latitude must be between -90 and 90 degrees' })
  latitude!: number;

  @IsLongitude({ message: 'Longitude must be between -180 and 180 degrees' })
  longitude!: number;

  @IsNumber({}, { message: 'Accuracy must be a number in meters' })
  @Min(0, { message: 'Accuracy cannot be negative' })
  accuracy!: number;

  @IsString({ message: 'Timestamp must be an ISO 8601 string or numeric timestamp' })
  timestamp!: string;

  @IsOptional()
  @IsNumber({}, { message: 'Speed must be a number in km/h' })
  speed?: number;
}
