import { Module } from "@nestjs/common";

import { ModelKeys } from "./model-keys.service";

// Each person's AI key, and the credit on it
@Module({ providers: [ModelKeys], exports: [ModelKeys] })
export class CreditsModule {}
