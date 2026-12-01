import { Module } from '@nestjs/common';

import { AuthModule } from '@/features/auth/auth.module';

import { SandwormController } from './sandworm.controller';

@Module({
  imports: [AuthModule],
  controllers: [SandwormController],
})
export class SandwormModule {}
