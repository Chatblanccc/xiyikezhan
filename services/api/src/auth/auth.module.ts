import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { CustomerAuthGuard } from './customer-auth.guard.js';
import { AuthService } from './auth.service.js';
import { StaffAuthGuard } from './staff-auth.guard.js';
import { StaffRolesGuard } from './roles.guard.js';

@Module({
  controllers: [AuthController],
  providers: [AuthService, CustomerAuthGuard, StaffAuthGuard, StaffRolesGuard],
  exports: [CustomerAuthGuard, StaffAuthGuard, StaffRolesGuard],
})
export class AuthModule {}
