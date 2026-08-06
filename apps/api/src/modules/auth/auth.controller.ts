import { Body, Controller, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import {
  ADMIN_ROLES,
  AuthRoles,
} from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { AuthService } from './auth.service';

class OtpRequestDto {
  @IsString()
  phone!: string;
}

class OtpVerifyDto {
  @IsString()
  phone!: string;

  @IsString()
  code!: string;

  @IsOptional()
  @IsString()
  name?: string;
}

class StaffLoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;
}

class StaffRegisterDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;

  @IsString()
  name!: string;

  @IsEnum(Role)
  role!: Role;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  registrationNo?: string;

  @IsOptional()
  @IsString()
  partnerId?: string;

  @IsOptional()
  @IsString()
  employerId?: string;
}

class SsoCallbackDto {
  @IsString()
  employerId!: string;

  @IsEmail()
  email!: string;

  @IsString()
  name!: string;

  @IsString()
  idpSubject!: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('otp/request')
  requestOtp(@Body() dto: OtpRequestDto) {
    return this.auth.requestOtp(dto.phone);
  }

  @Post('otp/verify')
  verifyOtp(@Body() dto: OtpVerifyDto) {
    return this.auth.verifyOtp(dto.phone, dto.code, dto.name);
  }

  @Post('staff/login')
  staffLogin(@Body() dto: StaffLoginDto) {
    return this.auth.staffLogin(dto.email, dto.password);
  }

  @AuthRoles(...ADMIN_ROLES)
  @Post('staff/register')
  staffRegister(@CurrentUser() user: AuthUser, @Body() dto: StaffRegisterDto) {
    return this.auth.registerStaff(user.sub, user.role as Role, dto);
  }

  @Post('sso/callback')
  ssoCallback(@Body() dto: SsoCallbackDto) {
    return this.auth.ssoCallback(dto);
  }
}
