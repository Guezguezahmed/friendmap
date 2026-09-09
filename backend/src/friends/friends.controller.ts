import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { FriendsService } from './friends.service';
import { CreateFriendRequestDto } from './dto/create-friend-request.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser, RequestUser } from '../auth/decorators/current-user.decorator';
import { LocationGateway } from '../location/location.gateway';

@UseGuards(JwtAuthGuard)
@Controller('friends')
export class FriendsController {
  constructor(
    private readonly friendsService: FriendsService,
    private readonly locationGateway: LocationGateway,
  ) {}

  @Get()
  async getFriends(@CurrentUser() user: RequestUser) {
    return this.friendsService.getFriends(user.id);
  }

  @Get('requests')
  async getRequests(@CurrentUser() user: RequestUser) {
    return this.friendsService.getPendingRequests(user.id);
  }

  @Post('request')
  async sendRequest(
    @CurrentUser() user: RequestUser,
    @Body() dto: CreateFriendRequestDto,
  ) {
    return this.friendsService.sendRequest(user.id, dto.identifier);
  }

  @HttpCode(HttpStatus.OK)
  @Post('request/:id/accept')
  async acceptRequest(
    @CurrentUser() user: RequestUser,
    @Param('id') requestId: string,
  ) {
    const result = await this.friendsService.acceptRequest(user.id, requestId);

    // After the friendship is confirmed, immediately exchange cached locations
    // between both users via socket so neither has to restart the app.
    //
    // user.id       = the acceptor
    // result.requesterId = the original requester
    try {
      await this.locationGateway.broadcastNewFriendship(user.id, result.requesterId);
    } catch (err) {
      // Non-critical — friendship was saved; just log the error.
      console.error('broadcastNewFriendship failed (non-fatal):', err);
    }

    return result;
  }

  @HttpCode(HttpStatus.OK)
  @Post('request/:id/reject')
  async rejectRequest(
    @CurrentUser() user: RequestUser,
    @Param('id') requestId: string,
  ) {
    return this.friendsService.rejectRequest(user.id, requestId);
  }

  @Delete(':friendId')
  async removeFriend(
    @CurrentUser() user: RequestUser,
    @Param('friendId') friendId: string,
  ) {
    return this.friendsService.removeFriend(user.id, friendId);
  }
}
