import {
  Controller,
  Get,
  Put,
  Post,
  Body,
  UseGuards,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { LocationService } from './location.service';
import { LocationGateway } from './location.gateway';
import { PublishLocationDto } from './dto/publish-location.dto';
import { UpdateLocationSettingsDto } from './dto/update-settings.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser, RequestUser } from '../auth/decorators/current-user.decorator';

@UseGuards(JwtAuthGuard)
@Controller('location')
export class LocationController {
  constructor(
    private readonly locationService: LocationService,
    private readonly locationGateway: LocationGateway,
  ) {}

  @Get('settings')
  async getSettings(@CurrentUser() user: RequestUser) {
    return this.locationService.getSettings(user.id);
  }

  @Put('settings')
  async updateSettings(
    @CurrentUser() user: RequestUser,
    @Body() dto: UpdateLocationSettingsDto,
  ) {
    return this.locationGateway.broadcastSettingsChange(user, dto);
  }

  /**
   * PRD: "A user can see their own location history for the last 24 h. Never anyone else's."
   */
  @Get('history')
  async getOwnHistory(
    @CurrentUser() user: RequestUser,
    @Query('hours') hours?: string,
  ) {
    const parsedHours = hours ? Math.min(Math.max(parseInt(hours, 10) || 24, 1), 24) : 24;
    return this.locationService.getOwnLocationHistory(user.id, parsedHours);
  }

  @Get('friends')
  async getVisibleFriendsLocations(@CurrentUser() user: RequestUser) {
    return this.locationService.getVisibleFriendsLocations(user.id);
  }

  @Post('publish')
  async publishLocation(
    @CurrentUser() user: RequestUser,
    @Body() dto: PublishLocationDto,
  ) {
    const result = await this.locationService.processLocationUpdate(user.id, dto);
    return {
      status: 'ok',
      payload: result.payload,
      viewersCount: result.authorizedViewerIds.length,
    };
  }
}
