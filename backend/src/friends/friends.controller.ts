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

@UseGuards(JwtAuthGuard)
@Controller('friends')
export class FriendsController {
  constructor(private readonly friendsService: FriendsService) {}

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
    return this.friendsService.acceptRequest(user.id, requestId);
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
