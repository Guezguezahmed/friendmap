import { Module } from '@nestjs/common';
import { LocationService } from './location.service';
import { LocationGateway } from './location.gateway';
import { LocationController } from './location.controller';
import { AuthModule } from '../auth/auth.module';
import { VisibilityModule } from '../visibility/visibility.module';

@Module({
  imports: [AuthModule, VisibilityModule],
  controllers: [LocationController],
  providers: [LocationService, LocationGateway],
  exports: [LocationService, LocationGateway],
})
export class LocationModule {}
